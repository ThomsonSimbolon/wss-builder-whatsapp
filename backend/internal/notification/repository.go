package notification

import (
	"fmt"

	"gorm.io/gorm"
)

// Repository handles database operations for notifications.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new notification repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// ListForUser returns paginated notifications for a specific user.
func (r *Repository) ListForUser(userID uint, onlyUnread bool, page, perPage int) ([]Notification, int64, error) {
	q := r.db.Model(&Notification{}).Where("user_id = ?", userID)
	if onlyUnread {
		q = q.Where("is_read = false")
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("notification.repository: count: %w", err)
	}

	offset := (page - 1) * perPage
	var notifs []Notification
	if err := q.Offset(offset).Limit(perPage).Order("created_at DESC").Find(&notifs).Error; err != nil {
		return nil, 0, fmt.Errorf("notification.repository: list: %w", err)
	}

	return notifs, total, nil
}

// FindByID retrieves a notification by ID.
func (r *Repository) FindByID(id uint) (*Notification, error) {
	var n Notification
	if err := r.db.First(&n, id).Error; err != nil {
		return nil, fmt.Errorf("notification.repository: find by id: %w", err)
	}
	return &n, nil
}

// Create inserts a new notification.
func (r *Repository) Create(n *Notification) error {
	if err := r.db.Create(n).Error; err != nil {
		return fmt.Errorf("notification.repository: create: %w", err)
	}
	return nil
}

// BulkCreate inserts multiple notifications (e.g. send to all admins).
func (r *Repository) BulkCreate(notifs []Notification) error {
	if len(notifs) == 0 {
		return nil
	}
	if err := r.db.Create(&notifs).Error; err != nil {
		return fmt.Errorf("notification.repository: bulk create: %w", err)
	}
	return nil
}

// MarkRead marks a specific notification as read for the given user.
func (r *Repository) MarkRead(id, userID uint) error {
	result := r.db.Model(&Notification{}).
		Where("id = ? AND user_id = ?", id, userID).
		Update("is_read", true)
	if result.Error != nil {
		return fmt.Errorf("notification.repository: mark read: %w", result.Error)
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

// MarkAllRead marks all notifications for a user as read.
func (r *Repository) MarkAllRead(userID uint) error {
	if err := r.db.Model(&Notification{}).
		Where("user_id = ? AND is_read = false", userID).
		Update("is_read", true).Error; err != nil {
		return fmt.Errorf("notification.repository: mark all read: %w", err)
	}
	return nil
}

// FindAdminUserIDs returns the IDs of all active admin users.
// Used when broadcasting device-level notifications to all admins.
func (r *Repository) FindAdminUserIDs() ([]uint, error) {
	var ids []uint
	if err := r.db.Table("users").
		Where("role = 'admin' AND is_active = true AND deleted_at IS NULL").
		Pluck("id", &ids).Error; err != nil {
		return nil, fmt.Errorf("notification.repository: find admin ids: %w", err)
	}
	return ids, nil
}
