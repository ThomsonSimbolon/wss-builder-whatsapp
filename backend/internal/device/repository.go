package device

import (
	"fmt"

	"gorm.io/gorm"
)

// Repository handles database operations for the device domain.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new device repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// List returns all devices, optionally filtered by status.
func (r *Repository) List(status string) ([]Device, error) {
	q := r.db.Model(&Device{})
	if status != "" {
		q = q.Where("status = ?", status)
	}

	var devices []Device
	if err := q.Order("created_at DESC").Find(&devices).Error; err != nil {
		return nil, fmt.Errorf("device.repository: list: %w", err)
	}
	return devices, nil
}

// FindByID retrieves a device by primary key.
func (r *Repository) FindByID(id uint) (*Device, error) {
	var d Device
	if err := r.db.First(&d, id).Error; err != nil {
		return nil, fmt.Errorf("device.repository: find by id: %w", err)
	}
	return &d, nil
}

// FindByIDInfo retrieves minimal device info for anti-ban calculations.
func (r *Repository) FindByIDInfo(id uint) (*DeviceInfo, error) {
	var d Device
	if err := r.db.Select("id, daily_limit, connected_at, warmup_level, total_messages_sent").
		First(&d, id).Error; err != nil {
		return nil, fmt.Errorf("device.repository: find by id info: %w", err)
	}
	return &DeviceInfo{
		ID:                d.ID,
		DailyLimit:        d.DailyLimit,
		ConnectedAt:       d.ConnectedAt,
		WarmupLevel:       d.WarmupLevel,
		TotalMessagesSent: d.TotalMessagesSent,
	}, nil
}

// FindByJID retrieves a device by its WhatsApp JID.
func (r *Repository) FindByJID(jid string) (*Device, error) {
	var d Device
	if err := r.db.Where("jid = ?", jid).First(&d).Error; err != nil {
		return nil, fmt.Errorf("device.repository: find by jid: %w", err)
	}
	return &d, nil
}

// Create inserts a new device record.
func (r *Repository) Create(d *Device) error {
	if err := r.db.Create(d).Error; err != nil {
		return fmt.Errorf("device.repository: create: %w", err)
	}
	return nil
}

// UpdateStatus updates only the status field of a device.
func (r *Repository) UpdateStatus(id uint, status string) error {
	if err := r.db.Model(&Device{}).Where("id = ?", id).
		Update("status", status).Error; err != nil {
		return fmt.Errorf("device.repository: update status: %w", err)
	}
	return nil
}

// UpdateJIDAndPhone sets the JID and phone number after a successful QR scan.
// Only sets ConnectedAt if it hasn't been set yet (preserving device warmup age).
func (r *Repository) UpdateJIDAndPhone(id uint, jid, phone, waMeowID string) error {
	if err := r.db.Model(&Device{}).Where("id = ?", id).Updates(map[string]interface{}{
		"jid":          jid,
		"phone":        phone,
		"wa_meow_id":   waMeowID,
		"status":       StatusConnected,
		"connected_at": gorm.Expr("COALESCE(connected_at, NOW())"), // Preserve original first connection time
	}).Error; err != nil {
		return fmt.Errorf("device.repository: update jid and phone: %w", err)
	}
	return nil
}

// UpdateWarmupLevels syncs the warmup_level in DB for all devices based on connected_at age.
func (r *Repository) UpdateWarmupLevels() error {
	// Level 3: connected for >= 30 days
	_ = r.db.Model(&Device{}).
		Where("connected_at IS NOT NULL AND connected_at <= DATE_SUB(NOW(), INTERVAL 30 DAY) AND warmup_level < 3").
		Update("warmup_level", 3).Error

	// Level 2: connected for >= 7 days but < 30 days
	_ = r.db.Model(&Device{}).
		Where("connected_at IS NOT NULL AND connected_at <= DATE_SUB(NOW(), INTERVAL 7 DAY) AND connected_at > DATE_SUB(NOW(), INTERVAL 30 DAY) AND warmup_level < 2").
		Update("warmup_level", 2).Error

	return nil
}

// IncrementMessageCount increments the total message counter for a device.
func (r *Repository) IncrementMessageCount(id uint) error {
	if err := r.db.Model(&Device{}).Where("id = ?", id).
		UpdateColumn("total_messages_sent", gorm.Expr("total_messages_sent + ?", 1)).Error; err != nil {
		return fmt.Errorf("device.repository: increment message count: %w", err)
	}
	return nil
}

// UpdateDailyLimit updates the daily limit for a device.
func (r *Repository) UpdateDailyLimit(id uint, limit int) error {
	if limit <= 0 {
		limit = DefaultDailyLimit
	}
	if limit > MaxDailyLimit {
		limit = MaxDailyLimit
	}
	if err := r.db.Model(&Device{}).Where("id = ?", id).
		Update("daily_limit", limit).Error; err != nil {
		return fmt.Errorf("device.repository: update daily limit: %w", err)
	}
	return nil
}

// Update saves all fields of a device record.
func (r *Repository) Update(d *Device) error {
	if err := r.db.Save(d).Error; err != nil {
		return fmt.Errorf("device.repository: update: %w", err)
	}
	return nil
}

// SoftDelete soft-deletes a device.
func (r *Repository) SoftDelete(id uint) error {
	result := r.db.Delete(&Device{}, id)
	if result.Error != nil {
		return fmt.Errorf("device.repository: delete: %w", result.Error)
	}
	if result.RowsAffected == 0 {
		return fmt.Errorf("device.repository: delete: %w", gorm.ErrRecordNotFound)
	}
	return nil
}

// ListAllForStartup returns all non-deleted devices that have a WaMeowID set and are not logged out,
// used during application startup to restore whatsmeow clients.
func (r *Repository) ListAllForStartup() ([]Device, error) {
	var devices []Device
	if err := r.db.Where("wa_meow_id != '' AND status != ?", StatusLoggedOut).Find(&devices).Error; err != nil {
		return nil, fmt.Errorf("device.repository: list for startup: %w", err)
	}
	return devices, nil
}

