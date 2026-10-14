package inbox

import (
	"context"
	"fmt"
	"time"

	"gorm.io/gorm"
)

// Repository handles database operations for conversations and messages.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new inbox repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// ─── Conversation repository methods ─────────────────────────────────────────

type ListParams struct {
	Page       int
	PerPage    int
	Status     string // filter by conversation status
	AssignedTo *uint  // filter by assigned CS user ID
	DeviceID   *uint  // filter by device
	Search     string // search in contact name/phone (requires join)
}

func (r *Repository) ListConversations(params ListParams) ([]Conversation, int64, error) {
	q := r.db.Model(&Conversation{}).
		Select("conversations.*, contacts.phone AS phone_number, contacts.name AS customer_name").
		Joins("LEFT JOIN contacts ON contacts.id = conversations.contact_id")

	if params.Status != "" {
		if params.Status == "open" {
			q = q.Where("conversations.status IN ('unassigned', 'assigned')")
		} else {
			q = q.Where("conversations.status = ?", params.Status)
		}
	}
	if params.AssignedTo != nil {
		q = q.Where("conversations.assigned_to = ?", *params.AssignedTo)
	}
	if params.DeviceID != nil {
		q = q.Where("conversations.device_id = ?", *params.DeviceID)
	}
	if params.Search != "" {
		q = q.Where("contacts.name LIKE ? OR contacts.phone LIKE ?", "%"+params.Search+"%", "%"+params.Search+"%")
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("inbox.repository: list conv count: %w", err)
	}

	offset := (params.Page - 1) * params.PerPage
	var convs []Conversation
	if err := q.Preload("AssignedUser").
		Offset(offset).Limit(params.PerPage).
		Order("conversations.last_message_at DESC").
		Find(&convs).Error; err != nil {
		return nil, 0, fmt.Errorf("inbox.repository: list conv: %w", err)
	}

	return convs, total, nil
}

func (r *Repository) FindConversationByID(id uint) (*Conversation, error) {
	var c Conversation
	err := r.db.Select("conversations.*, contacts.phone AS phone_number, contacts.name AS customer_name").
		Joins("LEFT JOIN contacts ON contacts.id = conversations.contact_id").
		Preload("AssignedUser").
		First(&c, id).Error
	if err != nil {
		return nil, fmt.Errorf("inbox.repository: find conv by id: %w", err)
	}
	return &c, nil
}

func (r *Repository) FindConversationByWaID(waID string) (*Conversation, error) {
	var c Conversation
	err := r.db.Select("conversations.*, contacts.phone AS phone_number, contacts.name AS customer_name").
		Joins("LEFT JOIN contacts ON contacts.id = conversations.contact_id").
		Preload("AssignedUser").
		Where("conversations.wa_id = ?", waID).
		First(&c).Error
	if err != nil {
		return nil, fmt.Errorf("inbox.repository: find conv by wa_id: %w", err)
	}
	return &c, nil
}

func (r *Repository) FindConversationByContact(deviceID, contactID uint) (*Conversation, error) {
	var c Conversation
	err := r.db.Select("conversations.*, contacts.phone AS phone_number, contacts.name AS customer_name").
		Joins("LEFT JOIN contacts ON contacts.id = conversations.contact_id").
		Preload("AssignedUser").
		Where("conversations.device_id = ? AND conversations.contact_id = ?", deviceID, contactID).
		Order("conversations.created_at DESC").
		First(&c).Error
	if err != nil {
		return nil, fmt.Errorf("inbox.repository: find conv by contact: %w", err)
	}
	return &c, nil
}

func (r *Repository) CreateConversation(c *Conversation) error {
	if err := r.db.Create(c).Error; err != nil {
		return fmt.Errorf("inbox.repository: create conv: %w", err)
	}
	return nil
}

func (r *Repository) UpdateConversation(c *Conversation) error {
	if err := r.db.Save(c).Error; err != nil {
		return fmt.Errorf("inbox.repository: update conv: %w", err)
	}
	return nil
}

func (r *Repository) UpdateConversationFields(id uint, fields map[string]interface{}) error {
	if err := r.db.Model(&Conversation{}).Where("id = ?", id).Updates(fields).Error; err != nil {
		return fmt.Errorf("inbox.repository: update conv fields: %w", err)
	}
	return nil
}

// ─── Message repository methods ───────────────────────────────────────────────

type MessageListParams struct {
	ConversationID uint
	Page           int
	PerPage        int
}

func (r *Repository) ListMessages(params MessageListParams) ([]Message, int64, error) {
	q := r.db.Model(&Message{}).Where("conversation_id = ?", params.ConversationID)

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("inbox.repository: list messages count: %w", err)
	}

	offset := (params.Page - 1) * params.PerPage
	var msgs []Message
	if err := q.Offset(offset).Limit(params.PerPage).Order("created_at ASC").Find(&msgs).Error; err != nil {
		return nil, 0, fmt.Errorf("inbox.repository: list messages: %w", err)
	}

	return msgs, total, nil
}

func (r *Repository) CreateMessage(m *Message) error {
	if err := r.db.Create(m).Error; err != nil {
		return fmt.Errorf("inbox.repository: create message: %w", err)
	}
	return nil
}

func (r *Repository) FindMessageByWaMsgID(waMsgID string) (*Message, error) {
	var m Message
	if err := r.db.Where("wa_msg_id = ?", waMsgID).First(&m).Error; err != nil {
		return nil, fmt.Errorf("inbox.repository: find message by wa_msg_id: %w", err)
	}
	return &m, nil
}

// UpdateMessageStatus updates delivery status for an outbound message.
// Implements tasks.MessageStatusUpdaterIface.
func (r *Repository) UpdateMessageStatus(_ context.Context, messageID uint, status string, failReason string) error {
	updates := map[string]interface{}{"status": status}
	if failReason != "" {
		updates["fail_reason"] = failReason
	}
	if err := r.db.Model(&Message{}).Where("id = ?", messageID).Updates(updates).Error; err != nil {
		return fmt.Errorf("inbox.repository: update message status: %w", err)
	}
	return nil
}

// UpdateMessageStatusWithoutContext updates message status without context (used by internal notes).
func (r *Repository) UpdateMessageStatusWithoutContext(messageID uint, status string) error {
	if err := r.db.Model(&Message{}).Where("id = ?", messageID).Update("status", status).Error; err != nil {
		return fmt.Errorf("inbox.repository: update message status without context: %w", err)
	}
	return nil
}

// UpdateLastMessageAt updates the conversation's last_message_at and unread count.
func (r *Repository) UpdateLastMessageAt(conversationID uint, t time.Time, incrementUnread bool) error {
	updates := map[string]interface{}{"last_message_at": t}
	if incrementUnread {
		updates["unread_count"] = gorm.Expr("unread_count + 1")
	}
	if err := r.db.Model(&Conversation{}).Where("id = ?", conversationID).Updates(updates).Error; err != nil {
		return fmt.Errorf("inbox.repository: update last message at: %w", err)
	}
	return nil
}

// FindCustomerIDByContactID checks if a customer record exists for the given contact ID.
func (r *Repository) FindCustomerIDByContactID(contactID uint) (*uint, error) {
	var custID uint
	if err := r.db.Table("customers").Select("id").Where("contact_id = ? AND deleted_at IS NULL", contactID).Take(&custID).Error; err != nil {
		return nil, err
	}
	return &custID, nil
}

// GetCustomerHistory returns conversations for a given customer ID (for the /customers/:id/history endpoint).
// Matches conversations linked directly via customer_id OR via the customer's contact_id.
func (r *Repository) GetCustomerHistory(customerID uint, limit int) ([]Conversation, error) {
	var convs []Conversation
	if err := r.db.Where("customer_id = ? OR contact_id = (SELECT contact_id FROM customers WHERE id = ? AND deleted_at IS NULL)", customerID, customerID).
		Order("last_message_at DESC").
		Limit(limit).
		Find(&convs).Error; err != nil {
		return nil, fmt.Errorf("inbox.repository: get customer history: %w", err)
	}
	return convs, nil
}

// FindLastInboundMessage retrieves the most recent inbound message for a conversation.
func (r *Repository) FindLastInboundMessage(conversationID uint) (*Message, error) {
	var m Message
	if err := r.db.Where("conversation_id = ? AND direction = ?", conversationID, MsgDirectionInbound).
		Order("created_at DESC").
		First(&m).Error; err != nil {
		return nil, fmt.Errorf("inbox.repository: find last inbound: %w", err)
	}
	return &m, nil
}

// GetRecentMessages retrieves the most recent messages for AI analysis, in chronological order.
func (r *Repository) GetRecentMessages(conversationID uint, limit int) ([]Message, error) {
	var msgs []Message
	if limit <= 0 {
		limit = 30
	}
	err := r.db.Where("conversation_id = ?", conversationID).
		Order("created_at DESC").
		Limit(limit).
		Find(&msgs).Error
	if err != nil {
		return nil, fmt.Errorf("inbox.repository: get recent messages: %w", err)
	}

	// Reverse to chronological order (oldest to newest)
	for i, j := 0, len(msgs)-1; i < j; i, j = i+1, j-1 {
		msgs[i], msgs[j] = msgs[j], msgs[i]
	}
	return msgs, nil
}
