package inbox

import (
	"time"

	"github.com/wss-builder/backend/internal/user"
	"gorm.io/gorm"
)

// ConversationStatus tracks the lifecycle of a conversation.
const (
	ConvStatusUnassigned = "unassigned"
	ConvStatusAssigned   = "assigned"
	ConvStatusResolved   = "resolved"
	// Phase 3: ConvStatusArchived = "archived"
)

// MessageDirection indicates whether a message was sent or received.
const (
	MsgDirectionInbound  = "inbound"
	MsgDirectionOutbound = "outbound"
)

// MessageType indicates the media type of a message.
const (
	MsgTypeText     = "text"
	MsgTypeImage    = "image"
	MsgTypeDocument = "document"
	MsgTypeAudio    = "audio"
	MsgTypeVideo    = "video"
)

// MessageStatus tracks delivery state for outbound messages.
const (
	MsgStatusQueued    = "queued"
	MsgStatusSent      = "sent"
	MsgStatusDelivered = "delivered"
	MsgStatusRead      = "read"
	MsgStatusFailed    = "failed"
)

// Conversation represents a chat thread between a device and a contact.
// One contact may have multiple conversations over time.
type Conversation struct {
	gorm.Model

	DeviceID      uint       `gorm:"not null;index"       json:"device_id"`
	ContactID     uint       `gorm:"not null;index"       json:"contact_id"`
	CustomerID    *uint      `gorm:"index"                json:"customer_id,omitempty"` // Set when CS assigns
	AssignedTo    *uint      `gorm:"index"                json:"assigned_to,omitempty"` // FK → users.id
	Status        string     `gorm:"not null;default:'unassigned';size:20;index" json:"status"`
	WaID          string     `gorm:"index;size:100"       json:"wa_id,omitempty"` // WhatsApp chat JID
	LastMessageAt     *time.Time `gorm:"index"                json:"last_message_at,omitempty"`
	LastAutoRepliedAt *time.Time `gorm:"index"                json:"last_auto_replied_at,omitempty"`
	UnreadCount       int        `gorm:"default:0"            json:"unread_count"`

	// Virtual fields and relations (populated via select/join and preloading)
	PhoneNumber  string     `gorm:"<-:false"             json:"phone_number"`
	CustomerName string     `gorm:"<-:false"             json:"customer_name"`
	AssignedUser *user.User `gorm:"foreignKey:AssignedTo" json:"assigned_user,omitempty"`

	// Phase 2: Tags     string `gorm:"type:json"` // conversation tags
	// Phase 2: Priority string `gorm:"size:20"` // "low" | "medium" | "high"
	// Phase 3: ArchivedAt *time.Time
}

// TableName overrides the default GORM table name.
func (Conversation) TableName() string { return "conversations" }

// Message represents a single message within a Conversation.
type Message struct {
	gorm.Model

	ConversationID uint   `gorm:"not null;index"       json:"conversation_id"`
	SenderID       *uint  `gorm:"index"                json:"sender_id,omitempty"` // nil = inbound from customer
	Direction      string `gorm:"not null;size:10"     json:"direction"` // "inbound" | "outbound"
	Type           string `gorm:"not null;default:'text';size:20" json:"type"`
	Body           string `gorm:"type:text"            json:"body,omitempty"`
	MediaURL       string `gorm:"size:1024"            json:"media_url,omitempty"`
	WaMsgID        string `gorm:"index;size:100"       json:"wa_msg_id,omitempty"`
	Status         string `gorm:"not null;default:'sent';size:20;index" json:"status"`
	FailReason     string `gorm:"size:512"             json:"fail_reason,omitempty"`
	ResponseTime   *int   `gorm:"default:null"         json:"response_time,omitempty"` // tracks SLA latency in seconds
	IsInternalNote bool   `gorm:"default:false"       json:"is_internal_note"` // CS internal note vs customer reply

	// Phase 3: MentionedIDs  string `gorm:"type:json"` // array of user IDs mentioned
	// Phase 3: Reactions      string `gorm:"type:json"`
}

// TableName overrides the default GORM table name.
func (Message) TableName() string { return "messages" }
