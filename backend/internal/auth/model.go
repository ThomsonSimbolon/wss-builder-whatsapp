package auth

import (
	"time"

	"gorm.io/gorm"
)

// RefreshToken stores issued refresh tokens for persistent session management.
// A user can have multiple active refresh tokens (multi-device support).
// On logout, the specific token used is revoked. On "logout all", all are revoked.
type RefreshToken struct {
	ID        uint           `gorm:"primaryKey;autoIncrement" json:"-"`
	UserID    uint           `gorm:"not null;index"          json:"-"`
	Token     string         `gorm:"uniqueIndex;not null;size:512" json:"-"`
	ExpiresAt time.Time      `gorm:"not null"                json:"-"`
	CreatedAt time.Time      `json:"-"`
	RevokedAt *time.Time     `gorm:"index"                   json:"-"`
	DeletedAt gorm.DeletedAt `gorm:"index"                   json:"-"`
}

// TableName overrides the GORM table name.
func (RefreshToken) TableName() string { return "refresh_tokens" }

// IsExpired returns true if the token has passed its expiry time.
func (rt *RefreshToken) IsExpired() bool {
	return time.Now().After(rt.ExpiresAt)
}

// IsRevoked returns true if the token has been explicitly revoked.
func (rt *RefreshToken) IsRevoked() bool {
	return rt.RevokedAt != nil
}

// IsValid returns true only if the token is neither expired nor revoked.
func (rt *RefreshToken) IsValid() bool {
	return !rt.IsExpired() && !rt.IsRevoked()
}
