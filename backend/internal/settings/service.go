package settings

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
)

// Service provides logic for settings management including API keys, Webhooks, and Auditing.
type Service struct {
	repo *Repository
}

// NewService creates a new settings service.
func NewService(repo *Repository) *Service {
	s := &Service{repo: repo}
	GlobalService = s // Assign singleton reference for global accessibility
	return s
}

// GlobalService singleton to allow easy calling from other domains without complex DI.
var GlobalService *Service

// ── Webhook Logic ────────────────────────────────────────────────────────────

// GetWebhook returns the current webhook settings.
func (s *Service) GetWebhook() (*WebhookSetting, error) {
	return s.repo.GetWebhook()
}

// UpdateWebhook updates the webhook settings.
func (s *Service) UpdateWebhook(url, secret, events string, isActive bool) error {
	w := &WebhookSetting{
		URL:      url,
		Secret:   secret,
		IsActive: isActive,
		Events:   events,
	}
	return s.repo.SaveWebhook(w)
}

// TestWebhook sends a test payload to the configured webhook URL.
func (s *Service) TestWebhook(url, secret string) error {
	payload := map[string]interface{}{
		"event":     "test",
		"timestamp": time.Now().Unix(),
		"data": map[string]interface{}{
			"message": "WSS Webhook Connection Test Successful!",
			"version": "v3.1 Enterprise",
		},
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("settings.service: test marshal: %w", err)
	}

	req, err := http.NewRequest(http.MethodPost, url, bytes.NewBuffer(body))
	if err != nil {
		return fmt.Errorf("settings.service: test request init: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "WSS-Webhook-Agent")

	// Sign the body if secret is provided
	if secret != "" {
		sig := computeHmac256(body, secret)
		req.Header.Set("X-Hub-Signature-256", "sha256="+sig)
	}

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("settings.service: test dispatch failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("settings.service: test webhook returned HTTP status %d", resp.StatusCode)
	}

	return nil
}

// TriggerWebhook pushes an event to the active webhook asynchronously.
func (s *Service) TriggerWebhook(event string, data interface{}) {
	go func() {
		w, err := s.repo.GetWebhook()
		if err != nil || w == nil || !w.IsActive {
			return
		}

		// Check if event is subscribed
		subscribed := false
		for _, e := range strings.Split(w.Events, ",") {
			if strings.TrimSpace(e) == event {
				subscribed = true
				break
			}
		}
		if !subscribed {
			return
		}

		payload := map[string]interface{}{
			"event":     event,
			"timestamp": time.Now().Unix(),
			"data":      data,
		}

		body, err := json.Marshal(payload)
		if err != nil {
			logger.Error("settings.service: failed to marshal webhook payload", zap.Error(err))
			return
		}

		req, err := http.NewRequest(http.MethodPost, w.URL, bytes.NewBuffer(body))
		if err != nil {
			logger.Error("settings.service: failed to create webhook request", zap.Error(err))
			return
		}

		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("User-Agent", "WSS-Webhook-Agent")

		if w.Secret != "" {
			sig := computeHmac256(body, w.Secret)
			req.Header.Set("X-Hub-Signature-256", "sha256="+sig)
		}

		client := &http.Client{Timeout: 10 * time.Second}
		resp, err := client.Do(req)
		if err != nil {
			logger.Warn("settings.service: webhook post failed", zap.String("url", w.URL), zap.Error(err))
			return
		}
		defer resp.Body.Close()

		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			logger.Warn("settings.service: webhook response status non-2xx", zap.Int("status", resp.StatusCode))
		}
	}()
}

// ── API Key Logic ─────────────────────────────────────────────────────────────

// ListAPIKeys retrieves all registered API keys.
func (s *Service) ListAPIKeys() ([]APIKey, error) {
	return s.repo.ListAPIKeys()
}

// CreateAPIKey generates a new plain-text API key, hashes it, and saves the metadata.
// Returns the raw unhashed key so it can be presented to the admin user once.
func (s *Service) CreateAPIKey(name string) (string, error) {
	tokenBytes := make([]byte, 24)
	if _, err := rand.Read(tokenBytes); err != nil {
		return "", fmt.Errorf("settings.service: rand read: %w", err)
	}
	token := hex.EncodeToString(tokenBytes)
	rawKey := "wss_" + token

	prefix := rawKey[:8] + "..." // wss_abcd...
	hash := computeSha256(rawKey)

	k := &APIKey{
		Name:     name,
		KeyHash:  hash,
		Prefix:   prefix,
		IsActive: true,
	}

	if err := s.repo.CreateAPIKey(k); err != nil {
		return "", err
	}

	return rawKey, nil
}

// DeleteAPIKey revokes/soft deletes the API key.
func (s *Service) DeleteAPIKey(id uint) error {
	return s.repo.DeleteAPIKey(id)
}

// ValidateAPIKey verifies an incoming raw key string, returns the key model if valid.
func (s *Service) ValidateAPIKey(rawKey string) (*APIKey, error) {
	hash := computeSha256(rawKey)
	k, err := s.repo.FindActiveByKeyHash(hash)
	if err != nil {
		return nil, err
	}

	// Update last used timestamp asynchronously
	go func(id uint) {
		_ = s.repo.UpdateLastUsed(id)
	}(k.ID)

	return k, nil
}

// ── Audit Log Logic ───────────────────────────────────────────────────────────

// ListAuditLogs retrieves paginated audit logs.
func (s *Service) ListAuditLogs(page, limit int) ([]AuditLog, int64, error) {
	return s.repo.ListAuditLogs(page, limit)
}

// LogActivity writes a new audit entry to the database.
func (s *Service) LogActivity(userID uint, email, action, target, ip, ua string) {
	go func() {
		if email == "" && userID > 0 {
			var u struct{ Email string }
			if err := s.repo.db.Table("users").Select("email").Where("id = ?", userID).Scan(&u).Error; err == nil {
				email = u.Email
			}
		}
		log := &AuditLog{
			UserID:    userID,
			UserEmail: email,
			Action:    action,
			Target:    target,
			IPAddress: ip,
			UserAgent: ua,
		}
		if err := s.repo.CreateAuditLog(log); err != nil {
			logger.Error("settings.service: failed to create audit log", zap.Error(err))
		}
	}()
}

// ── Utility Helpers ───────────────────────────────────────────────────────────

func computeSha256(data string) string {
	h := sha256.Sum256([]byte(data))
	return hex.EncodeToString(h[:])
}

func computeHmac256(body []byte, secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	return hex.EncodeToString(mac.Sum(nil))
}

// LogActivityGlobal is a helper function to easily call LogActivity from anywhere.
func LogActivityGlobal(ctx context.Context, userID uint, email, action, target, ip, ua string) {
	if GlobalService != nil {
		GlobalService.LogActivity(userID, email, action, target, ip, ua)
	}
}

// ── Business Hours Logic ─────────────────────────────────────────────────────

// GetBusinessHours returns current business hours settings.
func (s *Service) GetBusinessHours() (*BusinessHourSetting, error) {
	return s.repo.GetBusinessHours()
}

// UpdateBusinessHours saves updated business hours configuration.
func (s *Service) UpdateBusinessHours(bh *BusinessHourSetting) error {
	return s.repo.SaveBusinessHours(bh)
}

// IsWithinBusinessHours checks whether the given time falls within configured working hours.
// If outside business hours and auto-reply is active, returns (false, outOfOfficeMessage, nil).
// If inside business hours or auto-reply is inactive, returns (true, "", nil).
func (s *Service) IsWithinBusinessHours(t time.Time) (bool, string, error) {
	bh, err := s.repo.GetBusinessHours()
	if err != nil {
		return true, "", err
	}

	if !bh.IsAutoReplyActive {
		return true, "", nil
	}

	tz := bh.Timezone
	if tz == "" {
		tz = "Asia/Jakarta"
	}
	loc, err := time.LoadLocation(tz)
	if err != nil {
		loc = time.FixedZone("WIB", 7*3600)
	}

	local := t.In(loc)
	weekday := local.Weekday()
	currentHM := local.Format("15:04")

	var enabled bool
	var start, end string

	switch weekday {
	case time.Sunday:
		enabled = bh.SundayEnabled
		start = bh.SundayStart
		end = bh.SundayEnd
	case time.Monday:
		enabled = bh.MondayEnabled
		start = bh.MondayStart
		end = bh.MondayEnd
	case time.Tuesday:
		enabled = bh.TuesdayEnabled
		start = bh.TuesdayStart
		end = bh.TuesdayEnd
	case time.Wednesday:
		enabled = bh.WednesdayEnabled
		start = bh.WednesdayStart
		end = bh.WednesdayEnd
	case time.Thursday:
		enabled = bh.ThursdayEnabled
		start = bh.ThursdayStart
		end = bh.ThursdayEnd
	case time.Friday:
		enabled = bh.FridayEnabled
		start = bh.FridayStart
		end = bh.FridayEnd
	case time.Saturday:
		enabled = bh.SaturdayEnabled
		start = bh.SaturdayStart
		end = bh.SaturdayEnd
	}

	if !enabled {
		return false, bh.OutOfOfficeMessage, nil
	}

	if start != "" && end != "" {
		if currentHM < start || currentHM >= end {
			return false, bh.OutOfOfficeMessage, nil
		}
	}

	return true, "", nil
}

// ── Auto Assignment Logic ────────────────────────────────────────────────────

// GetAutoAssignment returns current auto assignment settings.
func (s *Service) GetAutoAssignment() (*AutoAssignmentSetting, error) {
	return s.repo.GetAutoAssignment()
}

// UpdateAutoAssignment saves updated auto assignment settings.
func (s *Service) UpdateAutoAssignment(aa *AutoAssignmentSetting) error {
	return s.repo.SaveAutoAssignment(aa)
}

