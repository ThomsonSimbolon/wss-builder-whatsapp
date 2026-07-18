package notification

import (
	"gorm.io/gorm"
)

// Notification type constants for MVP.
// These are the notification types sent to admin/CS users.
const (
	TypeDeviceLogout = "device_logout"
	TypeQueueFailed  = "queue_failed"
	TypeQRExpired    = "qr_expired"
	// Phase 2: TypeTicketAssigned = "ticket_assigned"
	// Phase 3: TypeFollowUpReminder = "follow_up_reminder"
	// Phase 3: TypeCampaignCompleted = "campaign_completed"
)

// RefType indicates what entity a notification is about.
const (
	RefTypeDevice      = "device"
	RefTypeMessage     = "message"
	RefTypeConversation = "conversation"
)

// Notification is a system message delivered to one or more users.
// For MVP, device-level notifications go to all admin users.
type Notification struct {
	gorm.Model

	UserID  uint   `gorm:"not null;index"       json:"user_id"`  // target user
	Type    string `gorm:"not null;size:50"     json:"type"`
	Title   string `gorm:"not null;size:255"    json:"title"`
	Body    string `gorm:"type:text"            json:"body,omitempty"`
	IsRead  bool   `gorm:"not null;default:false" json:"is_read"`
	RefID   *uint  `gorm:"index"                json:"ref_id,omitempty"` // FK to related entity
	RefType string `gorm:"size:50"              json:"ref_type,omitempty"`

	// Phase 2: Priority string `gorm:"size:20"` // "low" | "medium" | "high"
	// Phase 2: ChannelType string `gorm:"size:20"` // "in_app" | "email" | "push"
}

// TableName overrides the default GORM table name.
func (Notification) TableName() string { return "notifications" }
