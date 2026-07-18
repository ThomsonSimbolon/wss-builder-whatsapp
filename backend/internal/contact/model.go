package contact

import (
	"gorm.io/gorm"
)

// Source constants indicate how a contact was added to the system.
const (
	SourceManual      = "manual"
	SourceImportCSV   = "import_csv"
	SourceImportExcel = "import_excel"
	SourceWhatsApp    = "whatsapp" // auto-created when inbound message arrives from unknown number
)

// Contact represents a person known to the platform.
// Contacts may or may not be Customers (see Customer model).
type Contact struct {
	gorm.Model

	Name   string `gorm:"not null;size:255"       json:"name"`
	Phone  string `gorm:"uniqueIndex;not null;size:20" json:"phone"` // E.164 format: +628123456789
	Email  string `gorm:"size:255"                json:"email,omitempty"`
	Notes  string `gorm:"type:text"               json:"notes,omitempty"`
	Source string `gorm:"not null;default:'manual';size:20" json:"source"` // See Source constants
	CreatedByID *uint `gorm:"index"               json:"created_by_id,omitempty"`

	Tags          string `gorm:"type:text"               json:"tags,omitempty"`
	IsBlacklisted bool   `gorm:"default:false;index"     json:"is_blacklisted"`
	IsFavorite    bool   `gorm:"default:false;index"     json:"is_favorite"`
	// Phase 3: GroupID    *uint `gorm:"index"` // FK → contact_groups.id
	// Phase 3: SegmentIDs []Segment `gorm:"many2many:contact_segments;"`
}

// TableName overrides the default GORM table name.
func (Contact) TableName() string { return "contacts" }
