package template

import "gorm.io/gorm"

// MessageTemplate represents pre-approved or drafted broadcast messages for marketing campaigns.
type MessageTemplate struct {
	gorm.Model

	Name     string `gorm:"uniqueIndex;not null;size:255" json:"name"`     // e.g. "promo_lebaran"
	Content  string `gorm:"not null;size:2000"           json:"content"`  // e.g. "Halo {{name}}, nikmati promo diskon..."
	Category string `gorm:"size:100;default:'marketing'" json:"category"` // e.g. "marketing", "transactional"
}

// TableName overrides the default GORM table name.
func (MessageTemplate) TableName() string {
	return "message_templates"
}
