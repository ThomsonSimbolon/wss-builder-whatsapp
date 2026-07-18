package ticket

import (
	"time"
	"gorm.io/gorm"
)

// Priority constants
const (
	PriorityLow     = "low"
	PriorityMedium  = "medium"
	PriorityHigh    = "high"
	PriorityUrgent  = "urgent"
)

// Status constants
const (
	StatusOpen       = "open"
	StatusInProgress = "in_progress"
	StatusResolved   = "resolved"
	StatusClosed     = "closed"
)

// SLAStatus constants
const (
	SLAOnTrack  = "on_track"
	SLAAtRisk   = "at_risk"
	SLABreached = "breached"
)

// Ticket represents a formal task/customer issue that may originate from a conversation.
type Ticket struct {
	gorm.Model

	Title           string     `json:"title"`
	Description     string     `json:"description"`
	Priority        string     `json:"priority"` // low | medium | high | urgent
	Status          string     `json:"status"`  // open | in_progress | resolved | closed
	Category        string     `json:"category"` // billing | technical | complaint | general
	ConversationID  *uint      `json:"conversation_id,omitempty"`
	CustomerID      *uint      `json:"customer_id,omitempty"`
	AssignedTo      *uint      `json:"assigned_to,omitempty"`
	AssignedToName  string     `json:"assigned_to_name,omitempty"` // denormalized for read efficiency
	CreatedByID     uint       `json:"created_by_id"`
	CreatedByName   string     `json:"created_by_name,omitempty"`
	DueAt           *time.Time `json:"due_at,omitempty"`

	// SLA tracking
	FirstResponseAt *time.Time `json:"first_response_at,omitempty"`
	ResolvedAt      *time.Time `json:"resolved_at,omitempty"`
	SLAStatus       string     `json:"sla_status"`         // on_track | at_risk | breached
	SLABreachedAt   *time.Time `json:"sla_breached_at,omitempty"`

	// Metadata
	Tags  string `json:"tags,omitempty"` // comma-separated or JSON
	Source string `json:"source"`         // manual | conversation | campaign
}

// TableName overrides default GORM table name.
func (Ticket) TableName() string { return "tickets" }

// TicketComment represents an internal or external comment on a ticket.
type TicketComment struct {
	gorm.Model

	TicketID   uint   `json:"ticket_id"`
	AuthorID   uint   `json:"author_id"`
	AuthorName string `json:"author_name"`
	Content    string `json:"content"`
	IsInternal bool   `json:"is_internal"` // internal notes vs customer-visible replies
}

// TableName overrides default GORM table name.
func (TicketComment) TableName() string { return "ticket_comments" }

// SLAConfig maps priority to response-time SLAs.
var SLAConfig = map[string]time.Duration{
	PriorityLow:    24 * time.Hour,
	PriorityMedium: 8 * time.Hour,
	PriorityHigh:   4 * time.Hour,
	PriorityUrgent: 1 * time.Hour,
}
