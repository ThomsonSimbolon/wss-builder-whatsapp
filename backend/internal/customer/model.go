package customer

import (
	"github.com/wss-builder/backend/internal/contact"
	"github.com/wss-builder/backend/internal/user"
	"gorm.io/gorm"
)

// Customer represents an entity that has interacted via WhatsApp.
// Every Customer is linked to exactly one Contact.
// Multiple Conversations may belong to one Customer.
type Customer struct {
	gorm.Model

	ContactID    uint            `gorm:"uniqueIndex;not null" json:"contact_id"` // FK → contacts.id
	Contact      contact.Contact `gorm:"foreignKey:ContactID" json:"contact"`
	AssignedCSID *uint           `gorm:"index"                      json:"assigned_cs_id,omitempty"` // FK → users.id
	AssignedCS   *user.User      `gorm:"foreignKey:AssignedCSID" json:"assigned_cs,omitempty"`
	Notes        string          `gorm:"type:text"                  json:"notes,omitempty"`

	// Phase 2: Timeline JSON `gorm:"type:json"` // customer activity events
	// Phase 2: Labels []string `gorm:"type:json"`
	// Phase 3: FollowUpAt *time.Time
}

// TableName overrides the default GORM table name.
func (Customer) TableName() string { return "customers" }
