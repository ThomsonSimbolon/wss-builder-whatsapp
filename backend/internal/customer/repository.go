package customer

import (
	"fmt"

	"gorm.io/gorm"
)

// Repository handles database operations for the customer domain.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new customer repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

type ListParams struct {
	Page         int
	PerPage      int
	AssignedCSID *uint
}

func (r *Repository) List(params ListParams) ([]Customer, int64, error) {
	q := r.db.Model(&Customer{}).Preload("Contact").Preload("AssignedCS")

	if params.AssignedCSID != nil {
		q = q.Where("assigned_cs_id = ?", *params.AssignedCSID)
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("customer.repository: list count: %w", err)
	}

	offset := (params.Page - 1) * params.PerPage
	var customers []Customer
	if err := q.Offset(offset).Limit(params.PerPage).Order("created_at DESC").Find(&customers).Error; err != nil {
		return nil, 0, fmt.Errorf("customer.repository: list: %w", err)
	}

	return customers, total, nil
}

func (r *Repository) FindByID(id uint) (*Customer, error) {
	var c Customer
	if err := r.db.Preload("Contact").Preload("AssignedCS").First(&c, id).Error; err != nil {
		return nil, fmt.Errorf("customer.repository: find by id: %w", err)
	}
	return &c, nil
}

func (r *Repository) FindByContactID(contactID uint) (*Customer, error) {
	var c Customer
	if err := r.db.Where("contact_id = ?", contactID).First(&c).Error; err != nil {
		return nil, fmt.Errorf("customer.repository: find by contact id: %w", err)
	}
	return &c, nil
}

func (r *Repository) Create(c *Customer) error {
	if err := r.db.Create(c).Error; err != nil {
		return fmt.Errorf("customer.repository: create: %w", err)
	}
	return nil
}

func (r *Repository) Update(c *Customer) error {
	if err := r.db.Save(c).Error; err != nil {
		return fmt.Errorf("customer.repository: update: %w", err)
	}
	return nil
}
