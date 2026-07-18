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
func (r *Repository) UpdateJIDAndPhone(id uint, jid, phone, waMeowID string) error {
	if err := r.db.Model(&Device{}).Where("id = ?", id).Updates(map[string]interface{}{
		"jid":       jid,
		"phone":     phone,
		"wa_meow_id": waMeowID,
		"status":    StatusConnected,
	}).Error; err != nil {
		return fmt.Errorf("device.repository: update jid and phone: %w", err)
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

// ListAllForStartup returns all non-deleted devices that have a WaMeowID set,
// used during application startup to restore whatsmeow clients.
func (r *Repository) ListAllForStartup() ([]Device, error) {
	var devices []Device
	if err := r.db.Where("wa_meow_id != ''").Find(&devices).Error; err != nil {
		return nil, fmt.Errorf("device.repository: list for startup: %w", err)
	}
	return devices, nil
}
