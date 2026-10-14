package settings

import (
	"fmt"
	"time"

	"gorm.io/gorm"
)

// Repository handles database operations for the settings domain.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new settings repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// ── Webhook Settings ────────────────────────────────────────────────────────

// GetWebhook retrieves the single active webhook configuration.
// If no webhook setting exists, it returns a default unconfigured struct.
func (r *Repository) GetWebhook() (*WebhookSetting, error) {
	var w WebhookSetting
	err := r.db.Order("created_at desc").First(&w).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			// Return default configuration
			return &WebhookSetting{
				IsActive: false,
				Events:   "message:inbound",
			}, nil
		}
		return nil, fmt.Errorf("settings.repository: get webhook: %w", err)
	}
	return &w, nil
}

// SaveWebhook inserts or updates the webhook configuration.
func (r *Repository) SaveWebhook(w *WebhookSetting) error {
	var count int64
	r.db.Model(&WebhookSetting{}).Count(&count)

	if count > 0 {
		// Update the existing record
		var existing WebhookSetting
		if err := r.db.Order("created_at desc").First(&existing).Error; err == nil {
			w.ID = existing.ID
			w.CreatedAt = existing.CreatedAt
			if err := r.db.Save(w).Error; err != nil {
				return fmt.Errorf("settings.repository: update webhook: %w", err)
			}
			return nil
		}
	}

	// Insert as a new record
	if err := r.db.Create(w).Error; err != nil {
		return fmt.Errorf("settings.repository: create webhook: %w", err)
	}
	return nil
}

// ── API Key Settings ─────────────────────────────────────────────────────────

// ListAPIKeys retrieves all API keys that have not been soft deleted.
func (r *Repository) ListAPIKeys() ([]APIKey, error) {
	var keys []APIKey
	if err := r.db.Order("created_at desc").Find(&keys).Error; err != nil {
		return nil, fmt.Errorf("settings.repository: list api keys: %w", err)
	}
	return keys, nil
}

// CreateAPIKey inserts a new API key record.
func (r *Repository) CreateAPIKey(k *APIKey) error {
	if err := r.db.Create(k).Error; err != nil {
		return fmt.Errorf("settings.repository: create api key: %w", err)
	}
	return nil
}

// DeleteAPIKey soft deletes the API key.
func (r *Repository) DeleteAPIKey(id uint) error {
	if err := r.db.Delete(&APIKey{}, id).Error; err != nil {
		return fmt.Errorf("settings.repository: delete api key: %w", err)
	}
	return nil
}

// FindActiveByKeyHash searches for an active key using the hashed representation.
func (r *Repository) FindActiveByKeyHash(hash string) (*APIKey, error) {
	var k APIKey
	if err := r.db.Where("key_hash = ? AND is_active = ?", hash, true).First(&k).Error; err != nil {
		return nil, fmt.Errorf("settings.repository: find active key hash: %w", err)
	}
	return &k, nil
}

// UpdateLastUsed updates the last_used_at field for the key.
func (r *Repository) UpdateLastUsed(id uint) error {
	now := time.Now()
	if err := r.db.Model(&APIKey{}).Where("id = ?", id).Update("last_used_at", &now).Error; err != nil {
		return fmt.Errorf("settings.repository: update last used: %w", err)
	}
	return nil
}

// ── Audit Logs ──────────────────────────────────────────────────────────────

// ListAuditLogs returns a paginated list of audit logs.
func (r *Repository) ListAuditLogs(page, limit int) ([]AuditLog, int64, error) {
	var total int64
	if err := r.db.Model(&AuditLog{}).Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("settings.repository: audit log count: %w", err)
	}

	var logs []AuditLog
	offset := (page - 1) * limit
	if err := r.db.Offset(offset).Limit(limit).Order("created_at desc").Find(&logs).Error; err != nil {
		return nil, 0, fmt.Errorf("settings.repository: list audit logs: %w", err)
	}

	return logs, total, nil
}

// CreateAuditLog inserts a new audit log record.
func (r *Repository) CreateAuditLog(log *AuditLog) error {
	if err := r.db.Create(log).Error; err != nil {
		return fmt.Errorf("settings.repository: create audit log: %w", err)
	}
	return nil
}

// ── Business Hours Settings ──────────────────────────────────────────────────

// GetBusinessHours retrieves the single active business hours configuration.
// If none exists, it initializes and returns a default 08:30-17:30 Mon-Fri configuration.
func (r *Repository) GetBusinessHours() (*BusinessHourSetting, error) {
	var bh BusinessHourSetting
	err := r.db.Order("created_at desc").First(&bh).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			defaultBH := &BusinessHourSetting{
				Timezone:           "Asia/Jakarta",
				MondayEnabled:      true,
				MondayStart:        "08:30",
				MondayEnd:          "17:30",
				TuesdayEnabled:     true,
				TuesdayStart:       "08:30",
				TuesdayEnd:         "17:30",
				WednesdayEnabled:   true,
				WednesdayStart:     "08:30",
				WednesdayEnd:       "17:30",
				ThursdayEnabled:    true,
				ThursdayStart:      "08:30",
				ThursdayEnd:        "17:30",
				FridayEnabled:      true,
				FridayStart:        "08:30",
				FridayEnd:          "17:30",
				SaturdayEnabled:    false,
				SaturdayStart:      "08:30",
				SaturdayEnd:        "13:00",
				SundayEnabled:      false,
				SundayStart:        "08:30",
				SundayEnd:          "13:00",
				IsAutoReplyActive:  true,
				OutOfOfficeMessage: "Halo! Terima kasih telah menghubungi kami. Saat ini kami sedang berada di luar jam operasional (Senin - Jumat 08.30 - 17.30 WIB). Pesan Anda sudah kami simpan dan akan dibalas secepatnya di jam kerja berikutnya.",
				CooldownMinutes:    360,
			}
			_ = r.db.Create(defaultBH)
			return defaultBH, nil
		}
		return nil, fmt.Errorf("settings.repository: get business hours: %w", err)
	}
	return &bh, nil
}

// SaveBusinessHours inserts or updates the business hours configuration.
func (r *Repository) SaveBusinessHours(bh *BusinessHourSetting) error {
	var count int64
	r.db.Model(&BusinessHourSetting{}).Count(&count)

	if count > 0 {
		var existing BusinessHourSetting
		if err := r.db.Order("created_at desc").First(&existing).Error; err == nil {
			bh.ID = existing.ID
			bh.CreatedAt = existing.CreatedAt
			if err := r.db.Save(bh).Error; err != nil {
				return fmt.Errorf("settings.repository: update business hours: %w", err)
			}
			return nil
		}
	}

	if err := r.db.Create(bh).Error; err != nil {
		return fmt.Errorf("settings.repository: create business hours: %w", err)
	}
	return nil
}

// ── Auto Assignment Settings ─────────────────────────────────────────────────

// GetAutoAssignment retrieves the single auto assignment configuration.
func (r *Repository) GetAutoAssignment() (*AutoAssignmentSetting, error) {
	var aa AutoAssignmentSetting
	err := r.db.Order("created_at desc").First(&aa).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			defaultAA := &AutoAssignmentSetting{
				IsEnabled: true,
				Strategy:  "round_robin",
			}
			_ = r.db.Create(defaultAA)
			return defaultAA, nil
		}
		return nil, fmt.Errorf("settings.repository: get auto assignment: %w", err)
	}
	return &aa, nil
}

// SaveAutoAssignment inserts or updates the auto assignment configuration.
func (r *Repository) SaveAutoAssignment(aa *AutoAssignmentSetting) error {
	var count int64
	r.db.Model(&AutoAssignmentSetting{}).Count(&count)

	if count > 0 {
		var existing AutoAssignmentSetting
		if err := r.db.Order("created_at desc").First(&existing).Error; err == nil {
			aa.ID = existing.ID
			aa.CreatedAt = existing.CreatedAt
			if err := r.db.Save(aa).Error; err != nil {
				return fmt.Errorf("settings.repository: update auto assignment: %w", err)
			}
			return nil
		}
	}

	if err := r.db.Create(aa).Error; err != nil {
		return fmt.Errorf("settings.repository: create auto assignment: %w", err)
	}
	return nil
}

