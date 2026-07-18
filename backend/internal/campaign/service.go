package campaign

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math/rand"
	"strings"
	"time"

	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/pkg/logger"
	"go.mau.fi/whatsmeow/types"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

// DeviceSender defines the subset of device.Manager actions needed to blast messages.
type DeviceSender interface {
	SendMessage(ctx context.Context, deviceID uint, recipientJID types.JID, text string) error
}

// Service manages campaign operations and worker dispatch state.
type Service struct {
	repo        *Repository
	asynqClient *asynq.Client
	sender      DeviceSender
}

// NewService creates a new campaign service.
func NewService(repo *Repository, asynqClient *asynq.Client, sender DeviceSender) *Service {
	return &Service{
		repo:        repo,
		asynqClient: asynqClient,
		sender:      sender,
	}
}

// CreateInput is the payload to create a new campaign.
type CreateInput struct {
	Name        string
	DeviceID    uint
	TemplateID  *uint
	Content     string
	ScheduledAt *time.Time
	DelayMin    int
	DelayMax    int
	Recipients  []struct {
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
	if input.DeviceID == 0 {
		return nil, errors.New("device id is required")
	}

	delayMin := input.DelayMin
	if delayMin <= 0 {
		delayMin = 5
	}
	delayMax := input.DelayMax
	if delayMax <= delayMin {
		delayMax = delayMin + 10
	}

	campaign := &Campaign{
		Name:        input.Name,
		DeviceID:    input.DeviceID,
		TemplateID:  input.TemplateID,
		Content:     input.Content,
		Status:      StatusDraft,
		ScheduledAt: input.ScheduledAt,
		Total:       len(input.Recipients),
		DelayMin:    delayMin,
		DelayMax:    delayMax,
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

	if c.Status != StatusDraft && c.Status != StatusScheduled && c.Status != StatusFailed {
		return nil, fmt.Errorf("cannot start campaign from status %s", c.Status)
	}

	c.Status = StatusRunning
	if err := s.repo.Update(c); err != nil {
		return nil, err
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
		r.ErrorMsg = "invalid JID format"
		_ = s.repo.UpdateRecipient(r)
		c.Failed++
		_ = s.repo.Update(c)
		// Try next step immediately
		return s.enqueueProcessTask(campaignID, 0)
	}

	// Interpolate variables
	messageText := strings.ReplaceAll(c.Content, "{{name}}", r.Name)

	logger.Info("campaign.service: sending message",
		zap.Uint("campaign_id", campaignID),
		zap.String("phone", r.Phone))

	// Send message via Device service
	sendErr := s.sender.SendMessage(ctx, c.DeviceID, recipientJID, messageText)

	now := time.Now()
	r.SentAt = &now
	if sendErr != nil {
		r.Status = RecipientFailed
		r.ErrorMsg = sendErr.Error()
		c.Failed++
	} else {
		r.Status = RecipientSent
		c.Sent++
	}

	if err := s.repo.UpdateRecipient(r); err != nil {
		return err
	}
	if err := s.repo.Update(c); err != nil {
		return err
	}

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
