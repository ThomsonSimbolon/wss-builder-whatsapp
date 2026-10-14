package user

import (
	"time"

	"gorm.io/gorm"
)

// Role constants for MVP (Phase 2 will add granular permissions via RBAC table).
const (
	RoleAdmin      = "admin"
	RoleSupervisor = "supervisor"
	RoleCS         = "cs"
	RoleMarketing  = "marketing"
	RoleHRD        = "hrd"
)

// User represents an operator account in the system.
// Phase 2 additions are documented in comments but NOT implemented.
type User struct {
	gorm.Model

	Name         string     `gorm:"not null;size:255"         json:"name"`
	Email        string     `gorm:"uniqueIndex;not null;size:255" json:"email"`
	PasswordHash string     `gorm:"not null"                  json:"-"` // Never expose in JSON
	Role         string     `gorm:"not null;default:'cs';size:20" json:"role"` // "admin" | "cs"
	IsActive     bool       `gorm:"not null;default:true"     json:"is_active"`
	LastLoginAt  *time.Time `                                 json:"last_login_at,omitempty"`

	TeamID         *uint      `gorm:"index"                     json:"team_id,omitempty"` // FK → teams.id
	PresenceStatus string     `gorm:"size:20;default:'offline'" json:"presence_status"`    // 'online', 'away', 'busy', 'offline'
	LastAssignedAt *time.Time `gorm:"index"                     json:"last_assigned_at,omitempty"`
	// Phase 2: SuspendedAt *time.Time
	// Phase 2: SuspendReason string
}

// TableName overrides the default GORM table name.
func (User) TableName() string { return "users" }

// IsValidRole checks whether the given role is an accepted role value.
func IsValidRole(role string) bool {
	return role == RoleAdmin || role == RoleSupervisor || role == RoleCS || role == RoleMarketing || role == RoleHRD
}
