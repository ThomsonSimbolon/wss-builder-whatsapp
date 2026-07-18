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
