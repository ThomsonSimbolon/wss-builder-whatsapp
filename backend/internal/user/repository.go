package user

import (
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"
)

// Repository handles database operations for the user domain.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new user repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// ListParams holds pagination and filter options for listing users.
type ListParams struct {
	Page    int
	PerPage int
	Search  string // matches name or email
	Role    string // filter by role (optional)
}

// List returns a paginated list of users matching the given filters.
func (r *Repository) List(params ListParams) ([]User, int64, error) {
	q := r.db.Model(&User{})

	if params.Search != "" {
		like := "%" + params.Search + "%"
		q = q.Where("name LIKE ? OR email LIKE ?", like, like)
	}
	if params.Role != "" {
		q = q.Where("role = ?", params.Role)
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("user.repository: list count: %w", err)
	}

	offset := (params.Page - 1) * params.PerPage
	var users []User
	if err := q.Offset(offset).Limit(params.PerPage).Order("created_at DESC").Find(&users).Error; err != nil {
		return nil, 0, fmt.Errorf("user.repository: list: %w", err)
	}

	return users, total, nil
}

// FindByID retrieves a user by primary key.
func (r *Repository) FindByID(id uint) (*User, error) {
	var u User
	if err := r.db.First(&u, id).Error; err != nil {
		return nil, fmt.Errorf("user.repository: find by id: %w", err)
	}
	return &u, nil
}

// FindByEmail retrieves a user by email.
func (r *Repository) FindByEmail(email string) (*User, error) {
	var u User
	if err := r.db.Where("email = ?", email).First(&u).Error; err != nil {
		return nil, fmt.Errorf("user.repository: find by email: %w", err)
	}
	return &u, nil
}

// Create inserts a new user record.
func (r *Repository) Create(u *User) error {
	if err := r.db.Create(u).Error; err != nil {
		return fmt.Errorf("user.repository: create: %w", err)
	}
	return nil
}

// Update saves changes to a user record.
func (r *Repository) Update(u *User) error {
	if err := r.db.Save(u).Error; err != nil {
		return fmt.Errorf("user.repository: update: %w", err)
	}
	return nil
}

// UpdateFields performs a partial update of specific columns only.
func (r *Repository) UpdateFields(id uint, fields map[string]interface{}) error {
	if err := r.db.Model(&User{}).Where("id = ?", id).Updates(fields).Error; err != nil {
		return fmt.Errorf("user.repository: update fields: %w", err)
	}
	return nil
}

// SoftDelete performs a soft-delete on the user (sets deleted_at).
func (r *Repository) SoftDelete(id uint) error {
	result := r.db.Delete(&User{}, id)
	if result.Error != nil {
		return fmt.Errorf("user.repository: delete: %w", result.Error)
	}
	if result.RowsAffected == 0 {
		return fmt.Errorf("user.repository: delete: %w", gorm.ErrRecordNotFound)
	}
	return nil
}

// EmailExists checks whether a given email is already taken (excluding a specific user ID).
func (r *Repository) EmailExists(email string, excludeID uint) (bool, error) {
	var count int64
	q := r.db.Model(&User{}).Where("email = ?", email)
	if excludeID > 0 {
		q = q.Where("id != ?", excludeID)
	}
	if err := q.Count(&count).Error; err != nil {
		return false, fmt.Errorf("user.repository: email exists: %w", err)
	}
	return count > 0, nil
}

// FindNextAvailableCS finds the next online CS user for round-robin assignment.
func (r *Repository) FindNextAvailableCS() (*User, error) {
	var u User
	err := r.db.Where("role = ? AND presence_status = ? AND is_active = ?", RoleCS, "online", true).
		Order("last_assigned_at ASC, id ASC").
		First(&u).Error
	if err != nil {
		return nil, err
	}
	return &u, nil
}

// UpdatePresence updates the user's presence status.
func (r *Repository) UpdatePresence(id uint, status string) error {
	return r.db.Model(&User{}).Where("id = ?", id).Update("presence_status", status).Error
}

// TouchLastAssignedAt updates the last_assigned_at timestamp to now.
func (r *Repository) TouchLastAssignedAt(id uint) error {
	now := time.Now()
	return r.db.Model(&User{}).Where("id = ?", id).Update("last_assigned_at", &now).Error
}

// Sentinel errors
var ErrEmailTaken = errors.New("email is already in use")

