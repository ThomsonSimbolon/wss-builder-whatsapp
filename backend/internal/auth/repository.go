package auth

import (
	"errors"
	"fmt"
	"time"

	"github.com/wss-builder/backend/internal/user"
	"gorm.io/gorm"
)

// Repository handles all database operations for the auth domain.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new auth repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// FindUserByEmail retrieves a user by email address.
// Returns gorm.ErrRecordNotFound if no matching user exists.
func (r *Repository) FindUserByEmail(email string) (*user.User, error) {
	var u user.User
	if err := r.db.Where("email = ? AND is_active = true", email).First(&u).Error; err != nil {
		return nil, fmt.Errorf("auth.repository: find user by email: %w", err)
	}
	return &u, nil
}

// FindUserByID retrieves an active user by primary key.
func (r *Repository) FindUserByID(id uint) (*user.User, error) {
	var u user.User
	if err := r.db.Where("id = ? AND is_active = true", id).First(&u).Error; err != nil {
		return nil, fmt.Errorf("auth.repository: find user by id: %w", err)
	}
	return &u, nil
}

// UpdateLastLogin sets the last_login_at timestamp for a user.
func (r *Repository) UpdateLastLogin(userID uint) error {
	now := time.Now()
	if err := r.db.Model(&user.User{}).Where("id = ?", userID).Update("last_login_at", now).Error; err != nil {
		return fmt.Errorf("auth.repository: update last login: %w", err)
	}
	return nil
}

// CreateRefreshToken persists a new refresh token record.
func (r *Repository) CreateRefreshToken(rt *RefreshToken) error {
	if err := r.db.Create(rt).Error; err != nil {
		return fmt.Errorf("auth.repository: create refresh token: %w", err)
	}
	return nil
}

// FindRefreshToken retrieves a non-deleted refresh token by its token string.
func (r *Repository) FindRefreshToken(token string) (*RefreshToken, error) {
	var rt RefreshToken
	if err := r.db.Where("token = ?", token).First(&rt).Error; err != nil {
		return nil, fmt.Errorf("auth.repository: find refresh token: %w", err)
	}
	return &rt, nil
}

// RevokeRefreshToken sets RevokedAt on a specific token (single device logout).
func (r *Repository) RevokeRefreshToken(token string) error {
	now := time.Now()
	result := r.db.Model(&RefreshToken{}).
		Where("token = ? AND revoked_at IS NULL", token).
		Update("revoked_at", now)
	if result.Error != nil {
		return fmt.Errorf("auth.repository: revoke refresh token: %w", result.Error)
	}
	if result.RowsAffected == 0 {
		return fmt.Errorf("auth.repository: revoke refresh token: %w", gorm.ErrRecordNotFound)
	}
	return nil
}

// RevokeAllUserRefreshTokens revokes all active refresh tokens for a user (logout all devices).
func (r *Repository) RevokeAllUserRefreshTokens(userID uint) error {
	now := time.Now()
	if err := r.db.Model(&RefreshToken{}).
		Where("user_id = ? AND revoked_at IS NULL", userID).
		Update("revoked_at", now).Error; err != nil {
		return fmt.Errorf("auth.repository: revoke all tokens: %w", err)
	}
	return nil
}

// DeleteExpiredTokens is a maintenance helper — removes tokens older than the given cutoff.
// Can be called periodically by a background job (Phase 2).
func (r *Repository) DeleteExpiredTokens(before time.Time) error {
	if err := r.db.Where("expires_at < ?", before).Delete(&RefreshToken{}).Error; err != nil {
		return fmt.Errorf("auth.repository: delete expired tokens: %w", err)
	}
	return nil
}

// ErrTokenNotFound is returned when a refresh token cannot be found.
var ErrTokenNotFound = errors.New("refresh token not found")

type ActiveSession struct {
	ID        uint      `json:"id"`
	UserID    uint      `json:"userId"`
	UserName  string    `json:"userName"`
	UserEmail string    `json:"userEmail"`
	UserRole  string    `json:"userRole"`
	CreatedAt time.Time `json:"createdAt"`
	ExpiresAt time.Time `json:"expiresAt"`
}

// ListActiveSessions returns all valid refresh tokens joined with user information.
func (r *Repository) ListActiveSessions(page, perPage int) ([]ActiveSession, int64, error) {
	var total int64
	err := r.db.Table("refresh_tokens").
		Where("refresh_tokens.revoked_at IS NULL AND refresh_tokens.expires_at > ? AND refresh_tokens.deleted_at IS NULL", time.Now()).
		Count(&total).Error
	if err != nil {
		return nil, 0, fmt.Errorf("auth.repository: count active sessions: %w", err)
	}

	offset := (page - 1) * perPage
	var results []ActiveSession
	err = r.db.Table("refresh_tokens").
		Select("refresh_tokens.id, refresh_tokens.user_id, users.name as user_name, users.email as user_email, users.role as user_role, refresh_tokens.created_at, refresh_tokens.expires_at").
		Joins("join users on refresh_tokens.user_id = users.id").
		Where("refresh_tokens.revoked_at IS NULL AND refresh_tokens.expires_at > ? AND refresh_tokens.deleted_at IS NULL", time.Now()).
		Order("refresh_tokens.created_at DESC").
		Offset(offset).
		Limit(perPage).
		Scan(&results).Error
	if err != nil {
		return nil, 0, fmt.Errorf("auth.repository: list active sessions: %w", err)
	}
	return results, total, nil
}

// RevokeSessionByID revokes a specific refresh token session by its ID.
func (r *Repository) RevokeSessionByID(id uint) error {
	now := time.Now()
	result := r.db.Model(&RefreshToken{}).Where("id = ? AND revoked_at IS NULL", id).Update("revoked_at", now)
	if result.Error != nil {
		return fmt.Errorf("auth.repository: revoke session by id: %w", result.Error)
	}
	if result.RowsAffected == 0 {
		return fmt.Errorf("auth.repository: revoke session by id: %w", gorm.ErrRecordNotFound)
	}
	return nil
}
