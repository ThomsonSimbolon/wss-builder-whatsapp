package quickreply

import "gorm.io/gorm"

// QuickReply represents a pre-written message shortcut for operators.
type QuickReply struct {
	gorm.Model

	Shortcut    string `gorm:"uniqueIndex;not null;size:100" json:"shortcut"` // e.g. "greeting"
	Message     string `gorm:"not null;size:1000"           json:"message"`  // e.g. "Halo, terima kasih telah menghubungi kami..."
	Category    string `gorm:"size:100;default:'general'"   json:"category"` // e.g. "sales", "general"
}

// TableName overrides the default GORM table name.
func (QuickReply) TableName() string {
	return "quick_replies"
}
