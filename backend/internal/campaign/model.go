package campaign

import (
	"time"

	"gorm.io/gorm"
)

// Campaign status constants.
const (
	StatusDraft           = "draft"
	StatusPendingApproval = "pending_approval"
	StatusApproved        = "approved"
	StatusRejected        = "rejected"
	StatusScheduled       = "scheduled"
	StatusRunning         = "running"
	StatusPaused          = "paused"
	StatusCompleted       = "completed"
	StatusFailed          = "failed"
)

// Campaign represents a broadcast marketing event.
type Campaign struct {
	gorm.Model

	Name            string     `gorm:"not null;size:255"                 json:"name"`
	DeviceID        uint       `gorm:"not null"                          json:"device_id"`
	RotateDevices   bool       `gorm:"default:false"                     json:"rotate_devices"`
	DevicePool      string     `gorm:"size:255"                          json:"device_pool,omitempty"` // Comma-separated device IDs e.g. "1,2,5"
	TemplateID      *uint      `gorm:"index"                             json:"template_id,omitempty"`
	Content         string     `gorm:"type:text;not null"                json:"content"`
	Status          string     `gorm:"not null;default:'draft';size:20"  json:"status"`
	ApprovalStatus  string     `gorm:"size:20;default:'draft'"           json:"approval_status"` // "draft", "pending", "approved", "rejected"
	ApprovedByID    *uint      `json:"approved_by_id,omitempty"`
	ApprovedAt      *time.Time `json:"approved_at,omitempty"`
	RejectionReason string     `gorm:"size:500"                          json:"rejection_reason,omitempty"`
	ScheduledAt     *time.Time `gorm:"index"                             json:"scheduled_at,omitempty"`
	Total           int        `gorm:"not null;default:0"                json:"total"`
	Sent            int        `gorm:"not null;default:0"                json:"sent"`
	Failed          int        `gorm:"not null;default:0"                json:"failed"`
	DelayMin        int        `gorm:"not null;default:5"                json:"delay_min"`
	DelayMax        int        `gorm:"not null;default:15"               json:"delay_max"`
	MediaType       string     `gorm:"size:20;default:'text'"            json:"media_type"`
	MediaURL        string     `gorm:"size:1024"                         json:"media_url,omitempty"`
}

// TableName overrides the default GORM table name.
func (Campaign) TableName() string {
	return "campaigns"
}

// CampaignRecipient status constants.
const (
	RecipientPending = "pending"
	RecipientSent    = "sent"
	RecipientFailed  = "failed"
)

// CampaignRecipient represents a single recipient in a campaign.
type CampaignRecipient struct {
	gorm.Model

	CampaignID uint       `gorm:"not null;index"                     json:"campaign_id"`
	DeviceID   *uint      `gorm:"index"                              json:"device_id,omitempty"`
	Phone      string     `gorm:"not null;size:30"                   json:"phone"` // E.164 format
	Name       string     `gorm:"size:255"                           json:"name"`  // Used for {{name}} variable
	Status     string     `gorm:"not null;default:'pending';size:20" json:"status"`
	SentAt     *time.Time `json:"sent_at,omitempty"`
	ErrorMsg   string     `gorm:"type:text"                          json:"error_msg,omitempty"`
}

// TableName overrides the default GORM table name.
func (CampaignRecipient) TableName() string {
	return "campaign_recipients"
}
