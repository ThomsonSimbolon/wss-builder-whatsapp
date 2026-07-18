package team

import (
	"github.com/wss-builder/backend/internal/user"
	"gorm.io/gorm"
)

// Team represents a group of operator accounts (Users).
type Team struct {
	gorm.Model

	Name        string      `gorm:"uniqueIndex;not null;size:255" json:"name"`
	Description string      `gorm:"size:1000"                     json:"description"`
	Members     []user.User `gorm:"foreignKey:TeamID"             json:"members,omitempty"`
}

// TableName overrides the default GORM table name.
func (Team) TableName() string {
	return "teams"
}

// HRDNote represents an internal note created by HRD about a team or an individual employee.
type HRDNote struct {
	gorm.Model
	HRDUserID    uint   `gorm:"index;not null" json:"hrd_user_id"`
	TargetType   string `gorm:"not null;size:50" json:"target_type"` // "team" | "user"
	TargetTeamID *uint  `gorm:"index" json:"target_team_id,omitempty"`
	TargetUserID *uint  `gorm:"index" json:"target_user_id,omitempty"`
	Content      string `gorm:"type:text;not null" json:"content"`
}

// TableName overrides the default GORM table name.
func (HRDNote) TableName() string {
	return "hrd_notes"
}
