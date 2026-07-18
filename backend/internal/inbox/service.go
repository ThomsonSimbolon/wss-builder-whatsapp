package inbox

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/internal/contact"
	"github.com/wss-builder/backend/internal/worker/tasks"
	"github.com/wss-builder/backend/pkg/logger"
	"go.mau.fi/whatsmeow/types"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

// Service contains business logic for the shared inbox and conversations.
type Service struct {
	repo        *Repository
	contactSvc  *contact.Service
	asynqClient *asynq.Client
}

// NewService creates a new inbox service.
func NewService(repo *Repository, contactSvc *contact.Service, asynqClient *asynq.Client) *Service {
	return &Service{
		repo:        repo,
		contactSvc:  contactSvc,
		asynqClient: asynqClient,
	}
}

// ─── DTOs ─────────────────────────────────────────────────────────────────────

type SendMessageInput struct {
	ConversationID uint
	SenderID       uint   // The CS user sending the reply
	Type           string // "text" | "image" | "document"
	Body           string
	MediaURL       string
	IsInternalNote bool   // Internal note vs customer reply
}

// ─── Service methods ──────────────────────────────────────────────────────────

// ListConversations returns paginated conversations for the shared inbox.
func (s *Service) ListConversations(params ListParams) ([]Conversation, int64, error) {
	return s.repo.ListConversations(params)
}

// GetConversation returns a conversation with its messages.
func (s *Service) GetConversation(id uint) (*Conversation, []Message, error) {
	conv, err := s.repo.FindConversationByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrConversationNotFound
		}
		return nil, nil, fmt.Errorf("inbox.service: get conversation: %w", err)
	}

	msgs, _, err := s.repo.ListMessages(MessageListParams{
		ConversationID: id,
		Page:           1,
		PerPage:        50,
	})
	if err != nil {
		return nil, nil, fmt.Errorf("inbox.service: get messages: %w", err)
	}

	return conv, msgs, nil
}

// ListMessages returns paginated messages for a conversation.
func (s *Service) ListMessages(conversationID uint, page, perPage int) ([]Message, int64, error) {
	_, err := s.repo.FindConversationByID(conversationID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, 0, ErrConversationNotFound
		}
		return nil, 0, fmt.Errorf("inbox.service: list messages: find conv: %w", err)
	}

	return s.repo.ListMessages(MessageListParams{
		ConversationID: conversationID,
		Page:           page,
		PerPage:        perPage,
	})
}

// Assign assigns a conversation to a CS user.
func (s *Service) Assign(conversationID uint, csUserID uint) (*Conversation, error) {
	conv, err := s.repo.FindConversationByID(conversationID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrConversationNotFound
		}
		return nil, fmt.Errorf("inbox.service: assign: %w", err)
	}

	if csUserID == 0 {
		conv.AssignedTo = nil
		conv.Status = ConvStatusUnassigned
	} else {
		conv.AssignedTo = &csUserID
		conv.Status = ConvStatusAssigned
	}

	if err := s.repo.UpdateConversation(conv); err != nil {
		return nil, fmt.Errorf("inbox.service: assign: update: %w", err)
	}

	return conv, nil
}

// Resolve marks a conversation as resolved.
func (s *Service) Resolve(conversationID uint) (*Conversation, error) {
	conv, err := s.repo.FindConversationByID(conversationID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrConversationNotFound
		}
		return nil, fmt.Errorf("inbox.service: resolve: %w", err)
	}

	conv.Status = ConvStatusResolved
	if err := s.repo.UpdateConversation(conv); err != nil {
		return nil, fmt.Errorf("inbox.service: resolve: update: %w", err)
	}

	return conv, nil
}

// SendReply creates an outbound message record and enqueues it for delivery via Asynq.
func (s *Service) SendReply(input SendMessageInput) (*Message, error) {
	conv, err := s.repo.FindConversationByID(input.ConversationID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrConversationNotFound
		}
		return nil, fmt.Errorf("inbox.service: send reply: find conv: %w", err)
	}

	// Calculate SLA latency / response time in seconds
	var responseTime *int
	if lastInbound, err := s.repo.FindLastInboundMessage(conv.ID); err == nil {
		diff := int(time.Since(lastInbound.CreatedAt).Seconds())
		responseTime = &diff
	}

	// Create message record in "queued" state
	msg := &Message{
		ConversationID: input.ConversationID,
		SenderID:       &input.SenderID,
		Direction:      MsgDirectionOutbound,
		Type:           input.Type,
		Body:           input.Body,
		MediaURL:       input.MediaURL,
		Status:         MsgStatusQueued,
		ResponseTime:   responseTime,
		IsInternalNote: input.IsInternalNote,
	}

	if err := s.repo.CreateMessage(msg); err != nil {
		return nil, fmt.Errorf("inbox.service: send reply: create msg: %w", err)
	}

	// Update conversation last_message_at
	_ = s.repo.UpdateLastMessageAt(conv.ID, time.Now(), false)

	// Get the contact's WhatsApp JID to address the message
	// WaID on conversation is the chat JID (e.g. "628xxx@s.whatsapp.net")
	recipientJID := conv.WaID
	if recipientJID == "" {
		// Fallback: will be resolved from contact record
		recipientJID = fmt.Sprintf("@s.whatsapp.net")
	}

	// Enqueue outbound message task via Asynq — skip for internal notes
	if !input.IsInternalNote {
		if err := tasks.EnqueueOutboundMessage(s.asynqClient, tasks.OutboundPayload{
			DeviceID:     conv.DeviceID,
			RecipientJID: recipientJID,
			MessageID:    msg.ID,
			Type:         input.Type,
			Body:         input.Body,
			MediaURL:     input.MediaURL,
		}); err != nil {
			// Best effort: the message is already in DB as "queued",
			// the Asynq server will not pick it up but it's visible in DB
			return msg, fmt.Errorf("inbox.service: enqueue message: %w", err)
		}
	} else {
		// Internal notes are saved directly as "sent" — not sent to WhatsApp
		msg.Status = MsgStatusSent
		if err := s.repo.UpdateMessageStatus(context.Background(), msg.ID, MsgStatusSent, ""); err != nil {
			logger.Warn("inbox.service: failed to update internal note status", zap.Error(err))
		}
	}

	return msg, nil
}

// ProcessInboundMessage is called by the Asynq `message:inbound` worker.
// It finds or creates a contact + conversation, then stores the message.
// Implements tasks.InboxServiceIface.
func (s *Service) ProcessInboundMessage(ctx context.Context, payload tasks.InboundPayload) error {
	// Parse the sender JID to extract phone number
	senderJID, err := types.ParseJID(payload.Sender)
	if err != nil {
		return fmt.Errorf("inbox.service: parse sender jid %q: %w", payload.Sender, err)
	}

	phone := "+" + senderJID.User

	// Find or create contact
	ctct, err := s.contactSvc.FindOrCreateByPhone(phone, phone)
	if err != nil {
		return fmt.Errorf("inbox.service: find/create contact: %w", err)
	}

	if ctct.IsBlacklisted {
		// Silently drop incoming messages from blacklisted numbers
		return nil
	}

	// Find or create conversation
	conv, err := s.repo.FindConversationByWaID(payload.Chat)
	if err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return fmt.Errorf("inbox.service: find conv by wa_id: %w", err)
		}

		// Create new conversation
		conv = &Conversation{
			DeviceID:  payload.DeviceID,
			ContactID: ctct.ID,
			Status:    ConvStatusUnassigned,
			WaID:      payload.Chat,
		}
		if err := s.repo.CreateConversation(conv); err != nil {
			return fmt.Errorf("inbox.service: create conversation: %w", err)
		}
	}

	// Deduplicate: skip if we've already processed this WA message ID
	if _, err := s.repo.FindMessageByWaMsgID(payload.WaMsgID); err == nil {
		return nil // already processed
	}

	// Create message record
	msgTime := time.Unix(payload.Timestamp, 0)
	msg := &Message{
		ConversationID: conv.ID,
		Direction:      MsgDirectionInbound,
		Type:           MsgTypeText, // Type resolution from raw event deferred to Phase 2
		WaMsgID:        payload.WaMsgID,
		Status:         MsgStatusDelivered,
	}
	if err := s.repo.CreateMessage(msg); err != nil {
		return fmt.Errorf("inbox.service: create inbound message: %w", err)
	}

	_ = s.repo.UpdateLastMessageAt(conv.ID, msgTime, true)

	return nil
}

// GetCustomerHistory returns conversation history for a specific customer.
func (s *Service) GetCustomerHistory(customerID uint, limit int) ([]Conversation, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	return s.repo.GetCustomerHistory(customerID, limit)
}

// ─── Sentinel errors ──────────────────────────────────────────────────────────

var ErrConversationNotFound = errors.New("conversation not found")
