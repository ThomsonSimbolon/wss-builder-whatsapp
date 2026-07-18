package quickreply

import (
	"fmt"

	"gorm.io/gorm"
)

// Repository handles database operations for quick replies.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new quickreply repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// FindAll retrieves all quick replies.
func (r *Repository) FindAll() ([]QuickReply, error) {
	var qrs []QuickReply
	if err := r.db.Order("shortcut ASC").Find(&qrs).Error; err != nil {
		return nil, fmt.Errorf("quickreply.repository: find all: %w", err)
	}
	return qrs, nil
}

// FindByID retrieves a quick reply by ID.
func (r *Repository) FindByID(id uint) (*QuickReply, error) {
	var qr QuickReply
	if err := r.db.First(&qr, id).Error; err != nil {
		return nil, fmt.Errorf("quickreply.repository: find by id: %w", err)
	}
	return &qr, nil
}

// Create inserts a new quick reply.
func (r *Repository) Create(qr *QuickReply) error {
	if err := r.db.Create(qr).Error; err != nil {
		return fmt.Errorf("quickreply.repository: create: %w", err)
	}
	return nil
}

// Update updates a quick reply.
func (r *Repository) Update(qr *QuickReply) error {
	if err := r.db.Save(qr).Error; err != nil {
		return fmt.Errorf("quickreply.repository: update: %w", err)
	}
	return nil
}

// Delete soft-deletes a quick reply.
func (r *Repository) Delete(id uint) error {
	if err := r.db.Delete(&QuickReply{}, id).Error; err != nil {
		return fmt.Errorf("quickreply.repository: delete: %w", err)
	}
	return nil
}

// FindAllPaginated retrieves quick replies paginated.
func (r *Repository) FindAllPaginated(page, perPage int) ([]QuickReply, int64, error) {
	var total int64
	if err := r.db.Model(&QuickReply{}).Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("quickreply.repository: count all: %w", err)
	}

	offset := (page - 1) * perPage
	var qrs []QuickReply
	if err := r.db.Offset(offset).Limit(perPage).Order("shortcut ASC").Find(&qrs).Error; err != nil {
		return nil, 0, fmt.Errorf("quickreply.repository: find all paginated: %w", err)
	}
	return qrs, total, nil
}
