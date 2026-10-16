package campaign

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/hibiken/asynq"
	"github.com/redis/go-redis/v9"
	"github.com/wss-builder/backend/internal/device"
	"github.com/wss-builder/backend/pkg/logger"
	"github.com/wss-builder/backend/pkg/ratelimit"
	"go.mau.fi/whatsmeow/types"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

// === ANTI-BAN CONFIGURATION (Fase 1 & 2) ===

// Ban signals that WhatsApp returns when an account is restricted/banned
var banSignals = []string{
	"number is not on whatsapp",
	"account was banned",
	"account banned",
	"phone number is not registered",
	"too many requests",
	"rate limited",
	"temporarily blocked",
	"unsendable",
	"failed to send",
	"this number is not",
	"not a valid whatsapp",
}

// Anti-ban thresholds
const (
	MaxFailedRatio            = 0.15  // 15% - pause if exceeded
	MinMessagesForRatioCheck  = 10    // Only check ratio after 10+ messages
	DailyLimitWarningPercent  = 0.80 // 80% - send warning notification
)

// isBanSignal checks if an error message indicates a ban-related issue
func isBanSignal(errMsg string) bool {
	if errMsg == "" {
		return false
	}
	msg := strings.ToLower(errMsg)
	for _, signal := range banSignals {
		if strings.Contains(msg, signal) {
			return true
		}
	}
	return false
}

// === END ANTI-BAN CONFIGURATION ===

// DeviceSender defines the subset of device.Manager actions needed to blast messages.
type DeviceSender interface {
	SendMessage(ctx context.Context, deviceID uint, recipientJID types.JID, text string) error
	SendMedia(ctx context.Context, deviceID uint, recipientJID types.JID, data []byte, mediaType, mimeType, filename, caption string) error
}

// DeviceGetter defines the subset of device.Repository actions needed for anti-ban.
type DeviceGetter interface {
	FindByIDInfo(id uint) (*device.DeviceInfo, error)
	IncrementMessageCount(id uint) error
}

// DeviceLister defines the interface for listing available devices (for rotation).
// Uses device.Device to avoid import conflicts.
type DeviceLister interface {
	List(status string) ([]device.Device, error)
	FindByID(id uint) (*device.Device, error)
}

// Service manages campaign operations and worker dispatch state.
type Service struct {
	repo         *Repository
	asynqClient *asynq.Client
	sender       DeviceSender
	redis        *redis.Client
	deviceRepo   DeviceGetter
	rateLimiter  *ratelimit.TokenBucket
	deviceLister DeviceLister
}

// NewService creates a new campaign service.
func NewService(repo *Repository, asynqClient *asynq.Client, sender DeviceSender, redisClient *redis.Client, deviceRepo DeviceGetter) *Service {
	return &Service{
		repo:        repo,
		asynqClient: asynqClient,
		sender:      sender,
		redis:       redisClient,
		deviceRepo:  deviceRepo,
		rateLimiter: ratelimit.NewTokenBucket(redisClient),
	}
}

// NewServiceWithOptions creates a new campaign service with all options.
func NewServiceWithOptions(repo *Repository, asynqClient *asynq.Client, sender DeviceSender, redisClient *redis.Client, deviceRepo DeviceGetter, deviceLister DeviceLister) *Service {
	return &Service{
		repo:         repo,
		asynqClient:  asynqClient,
		sender:       sender,
		redis:        redisClient,
		deviceRepo:   deviceRepo,
		rateLimiter:  ratelimit.NewTokenBucket(redisClient),
		deviceLister: deviceLister,
	}
}

// CreateInput is the payload to create a new campaign.
type CreateInput struct {
	Name          string
	DeviceID      uint
	RotateDevices bool
	DevicePool    string // Comma-separated device IDs e.g. "1,2,5"
	TemplateID    *uint
	Content       string
	ScheduledAt   *time.Time
	DelayMin      int
	DelayMax      int
	MediaType     string
	MediaURL      string
	Recipients    []struct {
		Phone string
		Name  string
	}
}

// CreateCampaign saves the campaign and schedules it if scheduled_at is set.
func (s *Service) CreateCampaign(input CreateInput) (*Campaign, error) {
	if strings.TrimSpace(input.Name) == "" {
		return nil, errors.New("campaign name is required")
	}
	if strings.TrimSpace(input.Content) == "" {
		return nil, errors.New("campaign content is required")
	}

	if !input.RotateDevices && input.DeviceID == 0 {
		return nil, errors.New("device id is required")
	}

	if input.RotateDevices && input.DeviceID == 0 {
		if strings.TrimSpace(input.DevicePool) != "" {
			parts := strings.Split(input.DevicePool, ",")
			for _, p := range parts {
				if id, err := strconv.ParseUint(strings.TrimSpace(p), 10, 32); err == nil && id > 0 {
					input.DeviceID = uint(id)
					break
				}
			}
		}
		if input.DeviceID == 0 && s.deviceLister != nil {
			if list, err := s.deviceLister.List("connected"); err == nil && len(list) > 0 {
				input.DeviceID = list[0].ID
			}
		}
		if input.DeviceID == 0 {
			return nil, errors.New("tidak ada perangkat terhubung yang tersedia untuk rotasi kampanye")
		}
	}

	delayMin := input.DelayMin
	if delayMin <= 0 {
		delayMin = 5
	}
	delayMax := input.DelayMax
	if delayMax <= delayMin {
		delayMax = delayMin + 10
	}

	mediaType := input.MediaType
	if mediaType == "" {
		mediaType = "text"
	}

	campaign := &Campaign{
		Name:          input.Name,
		DeviceID:      input.DeviceID,
		RotateDevices: input.RotateDevices,
		DevicePool:    input.DevicePool,
		TemplateID:    input.TemplateID,
		Content:       input.Content,
		MediaType:     mediaType,
		MediaURL:      input.MediaURL,
		Status:        StatusDraft,
		ScheduledAt:   input.ScheduledAt,
		Total:         len(input.Recipients),
		DelayMin:      delayMin,
		DelayMax:      delayMax,
	}

	recipients := make([]CampaignRecipient, len(input.Recipients))
	for i, r := range input.Recipients {
		recipients[i] = CampaignRecipient{
			Phone:  normalizePhone(r.Phone),
			Name:   r.Name,
			Status: RecipientPending,
		}
	}

	if err := s.repo.Create(campaign, recipients); err != nil {
		return nil, err
	}

	// If scheduled for later, set status to scheduled
	if campaign.ScheduledAt != nil && campaign.ScheduledAt.After(time.Now()) {
		campaign.Status = StatusScheduled
		if err := s.repo.Update(campaign); err != nil {
			return nil, err
		}

		// Enqueue start task at scheduled time
		timeDiff := time.Until(*campaign.ScheduledAt)
		if err := s.enqueueProcessTask(campaign.ID, timeDiff); err != nil {
			logger.Error("campaign.service: failed to enqueue scheduled campaign", zap.Uint("campaign_id", campaign.ID), zap.Error(err))
		}
	}

	return campaign, nil
}

// GetCampaignByID returns campaign details with its recipients list.
func (s *Service) GetCampaignByID(id uint) (*Campaign, []CampaignRecipient, error) {
	c, err := s.repo.GetByID(id)
	if err != nil {
		return nil, nil, err
	}
	recipients, err := s.repo.GetRecipients(id)
	if err != nil {
		return nil, nil, err
	}
	return c, recipients, nil
}

// ListCampaigns returns all campaigns.
func (s *Service) ListCampaigns() ([]Campaign, error) {
	return s.repo.List()
}

// StartCampaign starts a draft campaign immediately.
func (s *Service) StartCampaign(id uint) (*Campaign, error) {
	c, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}

	if c.Status != StatusDraft && c.Status != StatusScheduled && c.Status != StatusFailed && c.Status != StatusApproved {
		return nil, fmt.Errorf("cannot start campaign from status %s", c.Status)
	}

	if c.Status == StatusPendingApproval || c.ApprovalStatus == "pending" {
		return nil, errors.New("kampanye sedang menunggu persetujuan (approval) sebelum dapat dijalankan")
	}
	if c.Status == StatusRejected || c.ApprovalStatus == "rejected" {
		return nil, fmt.Errorf("kampanye telah ditolak: %s", c.RejectionReason)
	}

	// === ANTI-BAN: Cooldown Period Check ===
	// Ensure device is not on active cooldown from another recent blast
	if s.redis != nil {
		cooldownKey := fmt.Sprintf("campaign:device:%d:last_campaign", c.DeviceID)
		lastCampaign, err := s.redis.Get(context.Background(), cooldownKey).Time()
		if err == nil {
			cooldownDuration := 30 * time.Minute // 30 minutes between active blasts
			if time.Since(lastCampaign) < cooldownDuration {
				waitTime := cooldownDuration - time.Since(lastCampaign)
				return nil, fmt.Errorf("perangkat sedang dalam masa jeda aman (cooldown) anti-ban. Tunggu %s sebelum memulai kampanye baru",
					waitTime.Round(time.Minute))
			}
		}
	}

	c.Status = StatusRunning
	if err := s.repo.Update(c); err != nil {
		return nil, err
	}

	// === ANTI-BAN: Activate Cooldown Key ===
	if s.redis != nil {
		cooldownKey := fmt.Sprintf("campaign:device:%d:last_campaign", c.DeviceID)
		s.redis.Set(context.Background(), cooldownKey, time.Now(), 1*time.Hour)
	}

	// Start the process chain
	if err := s.enqueueProcessTask(c.ID, 0); err != nil {
		return nil, fmt.Errorf("failed to enqueue runner: %w", err)
	}

	return c, nil
}

// PauseCampaign pauses a running campaign.
func (s *Service) PauseCampaign(id uint) (*Campaign, error) {
	c, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}

	if c.Status != StatusRunning {
		return nil, fmt.Errorf("cannot pause campaign from status %s", c.Status)
	}

	c.Status = StatusPaused
	if err := s.repo.Update(c); err != nil {
		return nil, err
	}

	return c, nil
}

// ResumeCampaign resumes a paused campaign.
func (s *Service) ResumeCampaign(id uint) (*Campaign, error) {
	c, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}

	if c.Status != StatusPaused {
		return nil, fmt.Errorf("cannot resume campaign from status %s", c.Status)
	}

	c.Status = StatusRunning
	if err := s.repo.Update(c); err != nil {
		return nil, err
	}

	// Restart the process chain
	if err := s.enqueueProcessTask(c.ID, 0); err != nil {
		return nil, fmt.Errorf("failed to enqueue runner: %w", err)
	}

	return c, nil
}

// DeleteCampaign deletes a campaign record.
func (s *Service) DeleteCampaign(id uint) error {
	return s.repo.Delete(id)
}

// SubmitApproval submits a draft campaign for supervisor/admin approval.
func (s *Service) SubmitApproval(id uint) (*Campaign, error) {
	c, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if c.Status != StatusDraft && c.Status != StatusRejected {
		return nil, fmt.Errorf("hanya kampanye berstatus draft atau ditolak yang dapat diajukan approval (status saat ini: %s)", c.Status)
	}

	c.Status = StatusPendingApproval
	c.ApprovalStatus = "pending"
	c.RejectionReason = ""
	if err := s.repo.Update(c); err != nil {
		return nil, err
	}
	return c, nil
}

// ApproveCampaign approves a pending campaign.
func (s *Service) ApproveCampaign(id uint, approverID uint) (*Campaign, error) {
	c, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if c.Status != StatusPendingApproval && c.ApprovalStatus != "pending" {
		return nil, fmt.Errorf("hanya kampanye berstatus pending approval yang dapat disetujui (status saat ini: %s)", c.Status)
	}

	now := time.Now()
	c.Status = StatusApproved
	c.ApprovalStatus = "approved"
	c.ApprovedByID = &approverID
	c.ApprovedAt = &now
	c.RejectionReason = ""

	if err := s.repo.Update(c); err != nil {
		return nil, err
	}
	return c, nil
}

// RejectCampaign rejects a pending campaign with a note.
func (s *Service) RejectCampaign(id uint, approverID uint, reason string) (*Campaign, error) {
	c, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if c.Status != StatusPendingApproval && c.ApprovalStatus != "pending" {
		return nil, fmt.Errorf("hanya kampanye berstatus pending approval yang dapat ditolak (status saat ini: %s)", c.Status)
	}

	now := time.Now()
	c.Status = StatusRejected
	c.ApprovalStatus = "rejected"
	c.ApprovedByID = &approverID
	c.ApprovedAt = &now
	c.RejectionReason = strings.TrimSpace(reason)

	if err := s.repo.Update(c); err != nil {
		return nil, err
	}
	return c, nil
}

// ProcessStep executes sending a message to a single recipient, updating database counts,
// and scheduling the next step of the chain if the campaign is still active.
func (s *Service) ProcessStep(ctx context.Context, campaignID uint) error {
	c, err := s.repo.GetByID(campaignID)
	if err != nil {
		return err
	}

	// If the campaign is in "scheduled" status when the task fires,
	// transition it to "running" status.
	if c.Status == StatusScheduled {
		c.Status = StatusRunning
		if err := s.repo.Update(c); err != nil {
			return fmt.Errorf("campaign.service: transition scheduled to running: %w", err)
		}
	} else if c.Status != StatusRunning {
		// Break the chain if the status has been changed (e.g. user paused it)
		logger.Info("campaign.service: runner chain stopped — status changed",
			zap.Uint("campaign_id", campaignID),
			zap.String("status", c.Status))
		return nil
	}

	// === ANTI-BAN: Device Selection & Multi-Device Rotation (Fase 3) ===
	targetDeviceID, err := s.selectDeviceForStep(c)
	if err != nil {
		logger.Warn("campaign.service: ⚠️ DEVICE ROTATION/QUOTA UNAVAILABLE",
			zap.Uint("campaign_id", campaignID),
			zap.Error(err))

		// Auto-pause campaign
		c.Status = StatusPaused
		if updateErr := s.repo.Update(c); updateErr != nil {
			logger.Error("campaign.service: failed to pause campaign", zap.Error(updateErr))
		}

		// Send notification to admin
		s.enqueueAntiBanNotification(NotificationTypeDailyLimitReached, c.DeviceID)

		return fmt.Errorf("pengiriman kampanye dijeda: %w", err)
	}

	// Check if target device daily limit warning (80%)
	if s.redis != nil && s.deviceRepo != nil {
		if deviceInfo, err := s.deviceRepo.FindByIDInfo(targetDeviceID); err == nil && deviceInfo != nil {
			dailyLimit := deviceInfo.GetWarmupDailyLimit()
			dailyCount, _ := s.getDailyCount(targetDeviceID)
			if dailyLimit > 0 {
				usagePercent := float64(dailyCount) / float64(dailyLimit)
				if usagePercent >= DailyLimitWarningPercent {
					logger.Info("campaign.service: ⚠️ Daily limit warning (80%)",
						zap.Uint("campaign_id", campaignID),
						zap.Uint("device_id", targetDeviceID),
						zap.Int("limit", dailyLimit),
						zap.Int("sent", dailyCount),
						zap.Float64("usage_percent", usagePercent*100))

					s.enqueueAntiBanNotification(NotificationTypeDailyLimitWarning, targetDeviceID)
				}
			}
		}
	}
	// === END DEVICE SELECTION & QUOTA CHECK ===

	// Get next pending recipient
	r, err := s.repo.GetNextPendingRecipient(campaignID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			// Finished sending to all recipients!
			c.Status = StatusCompleted
			logger.Info("campaign.service: campaign completed", zap.Uint("campaign_id", campaignID))
			return s.repo.Update(c)
		}
		return err
	}

	// Build JID
	// E.164 without prefix + -> add whatsapp suffix
	var cleanPhone strings.Builder
	for _, char := range r.Phone {
		if char >= '0' && char <= '9' {
			cleanPhone.WriteRune(char)
		}
	}
	recipientJID, err := types.ParseJID(cleanPhone.String() + "@s.whatsapp.net")
	if err != nil {
		now := time.Now()
		r.Status = RecipientFailed
		r.SentAt = &now
		r.DeviceID = &targetDeviceID
		r.ErrorMsg = "invalid JID format"
		_ = s.repo.UpdateRecipient(r)
		c.Failed++
		_ = s.repo.Update(c)
		// Try next step immediately
		return s.enqueueProcessTask(campaignID, 0)
	}

	// Interpolate variables
	messageText := strings.ReplaceAll(c.Content, "{{name}}", r.Name)

	// === ANTI-BAN: Rate Limiter (Fase 3) ===
	// Wait for token to ensure rate-limited sending on chosen device
	if s.rateLimiter != nil {
		minDelay := time.Duration(c.DelayMin) * time.Second
		if err := s.rateLimiter.WaitForToken(ctx, targetDeviceID, minDelay); err != nil {
			logger.Error("campaign.service: rate limiter wait failed",
				zap.Uint("campaign_id", campaignID),
				zap.Uint("device_id", targetDeviceID),
				zap.Error(err))
			// Continue anyway, don't block the campaign
		}
	}
	// === END RATE LIMITER ===

	logger.Info("campaign.service: sending message",
		zap.Uint("campaign_id", campaignID),
		zap.Uint("device_id", targetDeviceID),
		zap.String("phone", r.Phone))

	// Send message via chosen Device
	var sendErr error
	if c.MediaType != "" && c.MediaType != "text" && c.MediaURL != "" {
		data, mimeType, filename, err := resolveMediaFile(c.MediaURL)
		if err != nil {
			sendErr = fmt.Errorf("resolve media %s: %w", c.MediaURL, err)
		} else {
			sendErr = s.sender.SendMedia(ctx, targetDeviceID, recipientJID, data, c.MediaType, mimeType, filename, messageText)
		}
	} else {
		sendErr = s.sender.SendMessage(ctx, targetDeviceID, recipientJID, messageText)
	}

	now := time.Now()
	r.SentAt = &now
	r.DeviceID = &targetDeviceID

	// === ANTI-BAN: Ban Signal Detection (Fase 1) ===
	if sendErr != nil {
		errMsg := sendErr.Error()

		// Log all errors for monitoring
		logger.Warn("campaign.service: message send failed",
			zap.Uint("campaign_id", campaignID),
			zap.Uint("device_id", targetDeviceID),
			zap.String("phone", r.Phone),
			zap.String("error", errMsg))

		// Check if this is a ban signal
		if isBanSignal(errMsg) {
			logger.Error("campaign.service: ⚠️ BAN SIGNAL DETECTED",
				zap.Uint("campaign_id", campaignID),
				zap.Uint("device_id", targetDeviceID),
				zap.String("phone", r.Phone),
				zap.String("error", errMsg))

			r.Status = RecipientFailed
			r.ErrorMsg = "BAN_SIGNAL: " + errMsg
			c.Failed++

			// Auto-pause campaign to prevent further damage
			c.Status = StatusPaused
			if err := s.repo.Update(c); err != nil {
				logger.Error("campaign.service: failed to pause campaign on ban signal", zap.Error(err))
			}

			// Update recipient status
			if err := s.repo.UpdateRecipient(r); err != nil {
				logger.Error("campaign.service: failed to update recipient", zap.Error(err))
			}
			if err := s.repo.Update(c); err != nil {
				logger.Error("campaign.service: failed to update campaign", zap.Error(err))
			}

			// === ANTI-BAN: Send notification about ban signal (Fase 4) ===
			s.enqueueAntiBanNotification(NotificationTypeBanSignal, targetDeviceID)
			// === END BAN SIGNAL NOTIFICATION ===

			return fmt.Errorf("ban signal detected on device %d, campaign paused: %s", targetDeviceID, errMsg)
		}

		// Regular failure (not a ban signal)
		r.Status = RecipientFailed
		r.ErrorMsg = errMsg
		c.Failed++
	} else {
		r.Status = RecipientSent
		c.Sent++

		// === ANTI-BAN: Increment Daily Counter (Fase 2) ===
		if s.redis != nil {
			if err := s.incrementDailyCounter(targetDeviceID); err != nil {
				logger.Warn("campaign.service: failed to increment daily counter", zap.Error(err))
			}
		}
		if s.deviceRepo != nil {
			_ = s.deviceRepo.IncrementMessageCount(targetDeviceID)
		}
		// === END DAILY COUNTER ===
	}
	// === END ANTI-BAN ===

	if err := s.repo.UpdateRecipient(r); err != nil {
		return err
	}
	if err := s.repo.Update(c); err != nil {
		return err
	}

	// === ANTI-BAN: Failed Ratio Check (Fase 2) ===
	totalProcessed := c.Sent + c.Failed
	if totalProcessed >= MinMessagesForRatioCheck {
		failedRatio := float64(c.Failed) / float64(totalProcessed)
		if failedRatio > MaxFailedRatio {
			logger.Error("campaign.service: ⚠️ HIGH FAILED RATIO - PAUSING CAMPAIGN",
				zap.Uint("campaign_id", campaignID),
				zap.Float64("ratio", failedRatio*100),
				zap.Int("sent", c.Sent),
				zap.Int("failed", c.Failed))

			c.Status = StatusPaused
			if err := s.repo.Update(c); err != nil {
				logger.Error("campaign.service: failed to pause campaign on high failed ratio", zap.Error(err))
			}

			// TODO (Phase 2): Send notification to admin
			// === ANTI-BAN: Send notification about high failed ratio (Fase 4) ===
			s.enqueueAntiBanNotification(NotificationTypeHighFailedRatio, c.DeviceID)
			// === END FAILED RATIO NOTIFICATION ===

			return fmt.Errorf("high failed ratio (%.1f%% > %.0f%%), campaign paused", failedRatio*100, MaxFailedRatio*100)
		}
	}
	// === END FAILED RATIO CHECK ===

	// Schedule the next recipient send step with a random delay (anti-ban)
	delaySec := c.DelayMin
	if c.DelayMax > c.DelayMin {
		delaySec = c.DelayMin + rand.Intn(c.DelayMax-c.DelayMin+1)
	}

	return s.enqueueProcessTask(campaignID, time.Duration(delaySec)*time.Second)
}

// enqueueProcessTask enqueues the "campaign:process" task in Asynq.
func (s *Service) enqueueProcessTask(campaignID uint, delay time.Duration) error {
	payload := map[string]interface{}{
		"campaign_id": campaignID,
	}
	data, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	task := asynq.NewTask("campaign:process", data,
		asynq.Queue("default"),
		asynq.MaxRetry(1), // Do not retry single step multiple times, let status record errors
		asynq.Timeout(1*time.Minute),
	)

	opts := []asynq.Option{}
	if delay > 0 {
		opts = append(opts, asynq.ProcessIn(delay))
	}

	if _, err := s.asynqClient.Enqueue(task, opts...); err != nil {
		return fmt.Errorf("failed to enqueue process task: %w", err)
	}
	return nil
}

// normalizePhone normalizes a phone number to start with +
func normalizePhone(phone string) string {
	phone = strings.TrimSpace(phone)
	if !strings.HasPrefix(phone, "+") {
		phone = "+" + phone
	}
	return phone
}

// === ANTI-BAN: Redis Daily Counter Methods (Fase 2) ===

// getDailyKey generates the Redis key for daily message counter
func (s *Service) getDailyKey(deviceID uint) string {
	return fmt.Sprintf("device:%d:daily:%s", deviceID, time.Now().Format("2006-01-02"))
}

// incrementDailyCounter increments the daily message counter for a device
func (s *Service) incrementDailyCounter(deviceID uint) error {
	if s.redis == nil {
		return nil
	}

	key := s.getDailyKey(deviceID)

	// Use INCR to atomically increment
	count, err := s.redis.Incr(context.Background(), key).Result()
	if err != nil {
		return fmt.Errorf("failed to increment daily counter: %w", err)
	}

	// Set expiry on first increment (25 hours to handle timezone edge cases)
	if count == 1 {
		s.redis.Expire(context.Background(), key, 25*time.Hour)
	}

	logger.Debug("campaign.service: daily counter incremented",
		zap.Uint("device_id", deviceID),
		zap.Int64("count", count))

	return nil
}

// getDailyCount returns the current daily message count for a device
func (s *Service) getDailyCount(deviceID uint) (int, error) {
	if s.redis == nil {
		return 0, nil
	}

	key := s.getDailyKey(deviceID)
	count, err := s.redis.Get(context.Background(), key).Int()
	if err == redis.Nil {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("failed to get daily count: %w", err)
	}

	return count, nil
}

// GetDailyUsage returns the current daily usage info for a device
func (s *Service) GetDailyUsage(deviceID uint) (int, int, error) {
	if s.deviceRepo == nil {
		return 0, 0, fmt.Errorf("device repository not initialized")
	}

	deviceInfo, err := s.deviceRepo.FindByIDInfo(deviceID)
	if err != nil {
		return 0, 0, err
	}

	dailyLimit := deviceInfo.GetWarmupDailyLimit()
	dailyCount, err := s.getDailyCount(deviceID)
	if err != nil {
		return 0, dailyLimit, err
	}

	return dailyCount, dailyLimit, nil
}

// === END REDIS DAILY COUNTER ===

// selectDeviceForStep selects an available device for sending a campaign message step.
// For single-device campaigns, it verifies the assigned device has not exceeded its daily limit.
// For multi-device rotation, it picks the connected candidate with the most available daily quota.
func (s *Service) selectDeviceForStep(c *Campaign) (uint, error) {
	if !c.RotateDevices {
		if s.redis != nil && s.deviceRepo != nil {
			dailyCount, _ := s.getDailyCount(c.DeviceID)
			deviceInfo, err := s.deviceRepo.FindByIDInfo(c.DeviceID)
			if err == nil && deviceInfo != nil {
				dailyLimit := deviceInfo.GetWarmupDailyLimit()
				if dailyLimit > 0 && dailyCount >= dailyLimit {
					return 0, fmt.Errorf("perangkat %d telah mencapai batas limit harian (%d/%d)", c.DeviceID, dailyCount, dailyLimit)
				}
			}
		}
		return c.DeviceID, nil
	}

	// Multi-Device Rotation
	if s.deviceLister == nil || s.deviceRepo == nil {
		return c.DeviceID, nil
	}

	var candidateIDs []uint
	if strings.TrimSpace(c.DevicePool) != "" {
		for _, part := range strings.Split(c.DevicePool, ",") {
			part = strings.TrimSpace(part)
			if id, err := strconv.ParseUint(part, 10, 32); err == nil && id > 0 {
				candidateIDs = append(candidateIDs, uint(id))
			}
		}
	}

	// If no specific pool defined, use all connected devices
	if len(candidateIDs) == 0 {
		connected, err := s.deviceLister.List("connected")
		if err != nil {
			return 0, fmt.Errorf("gagal memeriksa daftar perangkat terhubung: %w", err)
		}
		for _, dev := range connected {
			candidateIDs = append(candidateIDs, dev.ID)
		}
	}

	if len(candidateIDs) == 0 {
		return 0, errors.New("tidak ada perangkat terhubung yang ditemukan untuk rotasi")
	}

	var bestDeviceID uint
	var bestRemaining int = -1

	for _, devID := range candidateIDs {
		dev, err := s.deviceLister.FindByID(devID)
		if err != nil || dev == nil || dev.Status != "connected" {
			continue // skip disconnected devices
		}

		deviceInfo, err := s.deviceRepo.FindByIDInfo(devID)
		if err != nil || deviceInfo == nil {
			continue
		}

		dailyLimit := deviceInfo.GetWarmupDailyLimit()
		dailyCount, _ := s.getDailyCount(devID)
		remaining := dailyLimit - dailyCount

		if remaining > 0 && remaining > bestRemaining {
			bestRemaining = remaining
			bestDeviceID = devID
		}
	}

	if bestDeviceID == 0 {
		return 0, errors.New("semua perangkat dalam rotasi telah mencapai batas pengiriman harian anti-ban atau terputus")
	}

	return bestDeviceID, nil
}

// getAvailableDeviceForRotation finds a device with remaining quota for campaign sending.
// Returns the device ID to use, or 0 if no device is available.
func (s *Service) getAvailableDeviceForRotation(originalDeviceID uint) (uint, bool, error) {
	if s.deviceLister == nil || s.redis == nil {
		return originalDeviceID, false, nil // No rotation possible
	}

	// Get all connected devices
	devices, err := s.deviceLister.List("connected")
	if err != nil {
		return 0, false, fmt.Errorf("failed to list devices: %w", err)
	}

	// Find first device with available quota (excluding original device if not preferred)
	var bestDevice *device.Device
	var bestAvailable int = -1

	for i := range devices {
		dev := &devices[i]
		if dev.ID == originalDeviceID {
			continue // Skip original device (it's at limit)
		}

		dailyCount, err := s.getDailyCount(dev.ID)
		if err != nil {
			continue
		}

		// Check if this device has remaining quota
		deviceInfo, err := s.deviceRepo.FindByIDInfo(dev.ID)
		if err != nil {
			continue
		}

		dailyLimit := deviceInfo.GetWarmupDailyLimit()
		available := dailyLimit - dailyCount

		if available > 0 && available > bestAvailable {
			bestDevice = dev
			bestAvailable = available
		}
	}

	if bestDevice == nil {
		return 0, false, fmt.Errorf("no available device with remaining quota")
	}

	return bestDevice.ID, true, nil
}

// GetRotationStatus returns the rotation status for all connected devices.
func (s *Service) GetRotationStatus() ([]map[string]interface{}, error) {
	if s.deviceLister == nil || s.redis == nil {
		return nil, fmt.Errorf("rotation not available")
	}

	devices, err := s.deviceLister.List("connected")
	if err != nil {
		return nil, err
	}

	status := make([]map[string]interface{}, 0, len(devices))
	for i := range devices {
		dev := &devices[i]
		dailyCount, _ := s.getDailyCount(dev.ID)
		deviceInfo, _ := s.deviceRepo.FindByIDInfo(dev.ID)

		var dailyLimit int
		if deviceInfo != nil {
			dailyLimit = deviceInfo.GetWarmupDailyLimit()
		}

		available := dailyLimit - dailyCount
		if available < 0 {
			available = 0
		}

		var usagePercent float64
		if dailyLimit > 0 {
			usagePercent = float64(dailyCount) / float64(dailyLimit) * 100
		}

		status = append(status, map[string]interface{}{
			"device_id":     dev.ID,
			"name":          dev.Name,
			"phone":         dev.Phone,
			"warmup_level":  dev.WarmupLevel,
			"status":        dev.Status,
			"daily_sent":    dailyCount,
			"daily_limit":   dailyLimit,
			"available":     available,
			"usage_percent": usagePercent,
		})
	}

	return status, nil
}

// === END MULTI-DEVICE ROTATION ===

// === ANTI-BAN: Notification Types (Fase 4) ===
const (
	NotificationTypeDailyLimitWarning = "daily_limit_warning"
	NotificationTypeDailyLimitReached = "daily_limit_reached"
	NotificationTypeBanSignal        = "ban_signal_detected"
	NotificationTypeHighFailedRatio  = "high_failed_ratio"
	NotificationTypeCampaignPaused   = "campaign_paused"
)

// enqueueAntiBanNotification enqueues a notification for anti-ban events.
func (s *Service) enqueueAntiBanNotification(notifType string, deviceID uint) {
	if s.asynqClient == nil {
		return
	}

	payload := map[string]interface{}{
		"device_id": deviceID,
		"type":      notifType,
	}
	data, err := json.Marshal(payload)
	if err != nil {
		logger.Error("campaign.service: failed to marshal notification payload", zap.Error(err))
		return
	}

	task := asynq.NewTask("notification:create", data, asynq.Queue("low"))
	if _, err := s.asynqClient.Enqueue(task); err != nil {
		logger.Error("campaign.service: failed to enqueue anti-ban notification",
			zap.String("type", notifType),
			zap.Uint("device_id", deviceID),
			zap.Error(err))
	}
}

// === END ANTI-BAN NOTIFICATIONS ===

// resolveMediaFile loads media bytes from a local file path or remote URL.
func resolveMediaFile(mediaURL string) ([]byte, string, string, error) {
	if mediaURL == "" {
		return nil, "", "", errors.New("media url is empty")
	}

	if strings.HasPrefix(mediaURL, "http://") || strings.HasPrefix(mediaURL, "https://") {
		client := &http.Client{Timeout: 30 * time.Second}
		resp, err := client.Get(mediaURL)
		if err != nil {
			return nil, "", "", fmt.Errorf("fetch remote media: %w", err)
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			return nil, "", "", fmt.Errorf("fetch remote media status: %d", resp.StatusCode)
		}

		data, err := io.ReadAll(resp.Body)
		if err != nil {
			return nil, "", "", fmt.Errorf("read remote media body: %w", err)
		}

		filename := filepath.Base(resp.Request.URL.Path)
		mimeType := resp.Header.Get("Content-Type")
		if mimeType == "" || mimeType == "application/octet-stream" {
			mimeType = http.DetectContentType(data)
		}

		return data, mimeType, filename, nil
	}

	cleanURL := strings.TrimPrefix(mediaURL, "/")
	data, err := os.ReadFile(cleanURL)
	if err != nil {
		data, err = os.ReadFile(filepath.Join("uploads", filepath.Base(cleanURL)))
		if err != nil {
			return nil, "", "", fmt.Errorf("read local media file %q: %w", mediaURL, err)
		}
	}

	filename := filepath.Base(cleanURL)
	mimeType := http.DetectContentType(data)

	return data, mimeType, filename, nil
}
