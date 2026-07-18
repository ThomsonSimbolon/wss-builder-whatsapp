package template

import (
	"fmt"

	"gorm.io/gorm"
)

// Repository handles database operations for message templates.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new template repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// FindAll retrieves all message templates.
func (r *Repository) FindAll() ([]MessageTemplate, error) {
	var templates []MessageTemplate
	if err := r.db.Order("name ASC").Find(&templates).Error; err != nil {
		return nil, fmt.Errorf("template.repository: find all: %w", err)
	}
	return templates, nil
}

// FindByID retrieves a message template by ID.
func (r *Repository) FindByID(id uint) (*MessageTemplate, error) {
	var t MessageTemplate
	if err := r.db.First(&t, id).Error; err != nil {
		return nil, fmt.Errorf("template.repository: find by id: %w", err)
	}
	return &t, nil
}

// Create inserts a new message template.
func (r *Repository) Create(t *MessageTemplate) error {
	if err := r.db.Create(t).Error; err != nil {
		return fmt.Errorf("template.repository: create: %w", err)
	}
	return nil
}

// Update updates a message template.
func (r *Repository) Update(t *MessageTemplate) error {
	if err := r.db.Save(t).Error; err != nil {
		return fmt.Errorf("template.repository: update: %w", err)
	}
	return nil
}

// Delete soft-deletes a message template.
func (r *Repository) Delete(id uint) error {
	if err := r.db.Delete(&MessageTemplate{}, id).Error; err != nil {
		return fmt.Errorf("template.repository: delete: %w", err)
	}
	return nil
}
