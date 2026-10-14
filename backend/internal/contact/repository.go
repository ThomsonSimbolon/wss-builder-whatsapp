package contact

import (
	"fmt"

	"gorm.io/gorm"
)

// Repository handles database operations for the contact domain.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new contact repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// ListParams holds pagination and filter options for listing contacts.
type ListParams struct {
	Page    int
	PerPage int
	Search  string // matches name or phone
}

// List returns a paginated list of contacts.
func (r *Repository) List(params ListParams) ([]Contact, int64, error) {
	q := r.db.Model(&Contact{})

	if params.Search != "" {
		like := "%" + params.Search + "%"
		q = q.Where("name LIKE ? OR phone LIKE ?", like, like)
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("contact.repository: list count: %w", err)
	}

	offset := (params.Page - 1) * params.PerPage
	var contacts []Contact
	if err := q.Offset(offset).Limit(params.PerPage).Order("created_at DESC").Find(&contacts).Error; err != nil {
		return nil, 0, fmt.Errorf("contact.repository: list: %w", err)
	}

	return contacts, total, nil
}

// FindByID retrieves a contact by primary key.
func (r *Repository) FindByID(id uint) (*Contact, error) {
	var c Contact
	if err := r.db.First(&c, id).Error; err != nil {
		return nil, fmt.Errorf("contact.repository: find by id: %w", err)
	}
	return &c, nil
}

// FindByPhone retrieves a contact by phone number.
func (r *Repository) FindByPhone(phone string) (*Contact, error) {
	var c Contact
	if err := r.db.Where("phone = ?", phone).First(&c).Error; err != nil {
		return nil, fmt.Errorf("contact.repository: find by phone: %w", err)
	}
	return &c, nil
}

// Create inserts a new contact.
func (r *Repository) Create(c *Contact) error {
	if err := r.db.Create(c).Error; err != nil {
		return fmt.Errorf("contact.repository: create: %w", err)
	}
	return nil
}

// Update saves changes to a contact.
func (r *Repository) Update(c *Contact) error {
	if err := r.db.Save(c).Error; err != nil {
		return fmt.Errorf("contact.repository: update: %w", err)
	}
	return nil
}

// SoftDelete soft-deletes a contact.
func (r *Repository) SoftDelete(id uint) error {
	result := r.db.Delete(&Contact{}, id)
	if result.Error != nil {
		return fmt.Errorf("contact.repository: delete: %w", result.Error)
	}
	if result.RowsAffected == 0 {
		return fmt.Errorf("contact.repository: delete: %w", gorm.ErrRecordNotFound)
	}
	return nil
}

// PhoneExists checks whether a given phone number is already registered.
func (r *Repository) PhoneExists(phone string, excludeID uint) (bool, error) {
	var count int64
	q := r.db.Model(&Contact{}).Where("phone = ?", phone)
	if excludeID > 0 {
		q = q.Where("id != ?", excludeID)
	}
	if err := q.Count(&count).Error; err != nil {
		return false, fmt.Errorf("contact.repository: phone exists: %w", err)
	}
	return count > 0, nil
}

// FindTemplateByID retrieves the content of a message template directly from the message_templates table.
func (r *Repository) FindTemplateByID(id uint) (string, error) {
	var content string
	err := r.db.Table("message_templates").Where("id = ? AND deleted_at IS NULL", id).Pluck("content", &content).Error
	if err != nil {
		return "", fmt.Errorf("contact.repository: find template by id: %w", err)
	}
	return content, nil
}

// FindByIDs retrieves contacts by a list of primary keys, excluding blacklisted.
func (r *Repository) FindByIDs(ids []uint) ([]Contact, error) {
	var contacts []Contact
	if len(ids) == 0 {
		return contacts, nil
	}
	err := r.db.Where("id IN ? AND is_blacklisted = ?", ids, false).Find(&contacts).Error
	return contacts, err
}

// FindRecipients finds non-blacklisted contacts matching a tag or favorite filter.
func (r *Repository) FindRecipients(tag string, favoriteOnly bool) ([]Contact, error) {
	var contacts []Contact
	q := r.db.Model(&Contact{}).Where("is_blacklisted = ?", false)
	if tag != "" {
		q = q.Where("tags LIKE ?", "%"+tag+"%")
	}
	if favoriteOnly {
		q = q.Where("is_favorite = ?", true)
	}
	err := q.Find(&contacts).Error
	return contacts, err
}

