package user

import (
	"errors"
	"fmt"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

const bcryptCost = 12

// Service contains all business logic for user management.
type Service struct {
	repo *Repository
}

// NewService creates a new user service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// ─── DTOs ─────────────────────────────────────────────────────────────────────

// CreateUserInput holds validated data for creating a new user.
type CreateUserInput struct {
	Name     string
	Email    string
	Password string
	Role     string
}

// UpdateUserInput holds validated data for updating a user.
type UpdateUserInput struct {
	Name     *string
	Email    *string
	Role     *string
	IsActive *bool
}

// ─── Service methods ──────────────────────────────────────────────────────────

// List returns paginated users.
func (s *Service) List(params ListParams) ([]User, int64, error) {
	return s.repo.List(params)
}

// GetByID returns a single user by ID.
func (s *Service) GetByID(id uint) (*User, error) {
	u, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("user.service: get: %w", err)
	}
	return u, nil
}

// Create validates input and creates a new user.
func (s *Service) Create(input CreateUserInput) (*User, error) {
	if !IsValidRole(input.Role) {
		return nil, ErrInvalidRole
	}

	taken, err := s.repo.EmailExists(input.Email, 0)
	if err != nil {
		return nil, fmt.Errorf("user.service: create: %w", err)
	}
	if taken {
		return nil, ErrEmailTaken
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(input.Password), bcryptCost)
	if err != nil {
		return nil, fmt.Errorf("user.service: hash password: %w", err)
	}

	u := &User{
		Name:         input.Name,
		Email:        input.Email,
		PasswordHash: string(hash),
		Role:         input.Role,
		IsActive:     true,
	}

	if err := s.repo.Create(u); err != nil {
		return nil, fmt.Errorf("user.service: create: %w", err)
	}

	return u, nil
}

// Update applies partial updates to a user.
func (s *Service) Update(id uint, input UpdateUserInput, requesterID uint) (*User, error) {
	u, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("user.service: update: %w", err)
	}

	if input.Email != nil && *input.Email != u.Email {
		taken, err := s.repo.EmailExists(*input.Email, id)
		if err != nil {
			return nil, fmt.Errorf("user.service: update: %w", err)
		}
		if taken {
			return nil, ErrEmailTaken
		}
		u.Email = *input.Email
	}

	if input.Name != nil {
		u.Name = *input.Name
	}
	if input.Role != nil {
		if !IsValidRole(*input.Role) {
			return nil, ErrInvalidRole
		}
		u.Role = *input.Role
	}
	if input.IsActive != nil {
		u.IsActive = *input.IsActive
	}

	if err := s.repo.Update(u); err != nil {
		return nil, fmt.Errorf("user.service: update: %w", err)
	}

	return u, nil
}

// Delete soft-deletes a user. Admin cannot delete themselves.
func (s *Service) Delete(id uint, requesterID uint) error {
	if id == requesterID {
		return ErrSelfDelete
	}

	_, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return fmt.Errorf("user.service: delete: %w", err)
	}

	if err := s.repo.SoftDelete(id); err != nil {
		return fmt.Errorf("user.service: delete: %w", err)
	}

	return nil
}

// ResetPassword sets a new password for the given user. Admin-only operation.
func (s *Service) ResetPassword(id uint, newPassword string) error {
	u, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return fmt.Errorf("user.service: reset password: %w", err)
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcryptCost)
	if err != nil {
		return fmt.Errorf("user.service: hash password: %w", err)
	}

	u.PasswordHash = string(hash)
	if err := s.repo.Update(u); err != nil {
		return fmt.Errorf("user.service: reset password: %w", err)
	}

	return nil
}

// UpdateOwnProfile allows a user to update their own name (not role, not email for security).
func (s *Service) UpdateOwnProfile(id uint, name string) (*User, error) {
	u, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("user.service: update profile: %w", err)
	}

	u.Name = name
	if err := s.repo.Update(u); err != nil {
		return nil, fmt.Errorf("user.service: update profile: %w", err)
	}

	return u, nil
}

// UpdatePresence changes the presence status of a user (online, away, busy, offline).
func (s *Service) UpdatePresence(id uint, status string) error {
	switch status {
	case "online", "away", "busy", "offline":
		return s.repo.UpdatePresence(id, status)
	default:
		return errors.New("invalid presence status: must be 'online', 'away', 'busy', or 'offline'")
	}
}

// FindNextAvailableCS returns the next online CS for round-robin assignment.
func (s *Service) FindNextAvailableCS() (*User, error) {
	return s.repo.FindNextAvailableCS()
}

// TouchLastAssignedAt updates the last assignment timestamp of a CS agent.
func (s *Service) TouchLastAssignedAt(id uint) error {
	return s.repo.TouchLastAssignedAt(id)
}


// ─── Sentinel errors ──────────────────────────────────────────────────────────

var ErrNotFound    = errors.New("user not found")
var ErrInvalidRole = errors.New("invalid role: must be 'admin', 'cs', 'marketing', or 'hrd'")
var ErrSelfDelete  = errors.New("admin cannot delete their own account")
