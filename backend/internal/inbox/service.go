package inbox

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/internal/contact"
	"github.com/wss-builder/backend/internal/settings"
	"github.com/wss-builder/backend/internal/user"
	"github.com/wss-builder/backend/internal/worker/tasks"
	"github.com/wss-builder/backend/pkg/logger"
	"github.com/wss-builder/backend/pkg/sse"
	"go.mau.fi/whatsmeow/types"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

// BusinessHoursChecker checks business hours and auto-reply config.
type BusinessHoursChecker interface {
	IsWithinBusinessHours(t time.Time) (bool, string, error)
	GetBusinessHours() (*settings.BusinessHourSetting, error)
	GetAutoAssignment() (*settings.AutoAssignmentSetting, error)
}

// CSAssigner picks and updates available CS agents.
type CSAssigner interface {
	FindNextAvailableCS() (*user.User, error)
	TouchLastAssignedAt(id uint) error
}

// Service contains business logic for the shared inbox and conversations.
type Service struct {
	repo        *Repository
	contactSvc  *contact.Service
	asynqClient *asynq.Client
	settingsSvc BusinessHoursChecker
	userSvc     CSAssigner
}

// NewService creates a new inbox service.
func NewService(repo *Repository, contactSvc *contact.Service, asynqClient *asynq.Client) *Service {
	return &Service{
		repo:        repo,
		contactSvc:  contactSvc,
		asynqClient: asynqClient,
	}
}

// SetSettingsService injects the settings service.
func (s *Service) SetSettingsService(svc BusinessHoursChecker) {
	s.settingsSvc = svc
}

// SetUserService injects the user service for assignment.
func (s *Service) SetUserService(svc CSAssigner) {
	s.userSvc = svc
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

	if s.userSvc != nil && csUserID > 0 {
		_ = s.userSvc.TouchLastAssignedAt(csUserID)
	}

	sse.PublishGlobal("conversation:assigned", map[string]interface{}{
		"conversation_id": conv.ID,
		"assigned_to":     conv.AssignedTo,
		"status":          conv.Status,
	})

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
		phone := strings.TrimPrefix(conv.PhoneNumber, "+")
		if phone == "" && conv.ContactID != 0 {
			if ctct, err := s.contactSvc.GetByID(conv.ContactID); err == nil && ctct != nil {
				phone = strings.TrimPrefix(ctct.Phone, "+")
			}
		}
		if phone == "" {
			return nil, fmt.Errorf("inbox.service: recipient phone number cannot be determined for conversation %d", conv.ID)
		}
		recipientJID = phone + "@s.whatsapp.net"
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

		var custID *uint
		if id, err := s.repo.FindCustomerIDByContactID(ctct.ID); err == nil {
			custID = id
		}

		// Create new conversation
		conv = &Conversation{
			DeviceID:   payload.DeviceID,
			ContactID:  ctct.ID,
			CustomerID: custID,
			Status:     ConvStatusUnassigned,
			WaID:       payload.Chat,
		}
		if err := s.repo.CreateConversation(conv); err != nil {
			return fmt.Errorf("inbox.service: create conversation: %w", err)
		}
	} else if conv.CustomerID == nil {
		if id, err := s.repo.FindCustomerIDByContactID(ctct.ID); err == nil && id != nil {
			conv.CustomerID = id
			_ = s.repo.UpdateConversation(conv)
		}
	}

	// Deduplicate: skip if we've already processed this WA message ID
	if _, err := s.repo.FindMessageByWaMsgID(payload.WaMsgID); err == nil {
		return nil // already processed
	}

	// Create message record
	msgTime := time.Unix(payload.Timestamp, 0)
	msgType := payload.Type
	if msgType == "" {
		msgType = MsgTypeText
	}
	msg := &Message{
		ConversationID: conv.ID,
		Direction:      MsgDirectionInbound,
		Type:           msgType,
		Body:           payload.Body,
		WaMsgID:        payload.WaMsgID,
		Status:         MsgStatusDelivered,
	}
	if err := s.repo.CreateMessage(msg); err != nil {
		return fmt.Errorf("inbox.service: create inbound message: %w", err)
	}

	_ = s.repo.UpdateLastMessageAt(conv.ID, msgTime, true)

	// Auto-assign to online CS if conversation is unassigned
	if conv.Status == ConvStatusUnassigned && conv.AssignedTo == nil && s.settingsSvc != nil && s.userSvc != nil {
		if aa, err := s.settingsSvc.GetAutoAssignment(); err == nil && aa.IsEnabled {
			if cs, err := s.userSvc.FindNextAvailableCS(); err == nil && cs != nil {
				conv.AssignedTo = &cs.ID
				conv.Status = ConvStatusAssigned
				if err := s.repo.UpdateConversation(conv); err == nil {
					_ = s.userSvc.TouchLastAssignedAt(cs.ID)
					logger.Info("inbox.service: auto-assigned conversation",
						zap.Uint("conversation_id", conv.ID),
						zap.Uint("cs_id", cs.ID),
						zap.String("cs_name", cs.Name),
					)
				}
			}
		}
	}

	// Check Business Hours and trigger Out-of-Office Auto-Reply if applicable
	if s.settingsSvc != nil {
		withinHours, outOfOfficeMsg, err := s.settingsSvc.IsWithinBusinessHours(time.Now())
		if err == nil && !withinHours && strings.TrimSpace(outOfOfficeMsg) != "" {
			cooldownMinutes := 360 // default 6 hours
			if bh, err := s.settingsSvc.GetBusinessHours(); err == nil && bh != nil && bh.CooldownMinutes > 0 {
				cooldownMinutes = bh.CooldownMinutes
			}

			shouldReply := conv.LastAutoRepliedAt == nil || time.Since(*conv.LastAutoRepliedAt) >= time.Duration(cooldownMinutes)*time.Minute
			if shouldReply {
				now := time.Now()
				conv.LastAutoRepliedAt = &now
				_ = s.repo.UpdateConversation(conv)

				// Create outbound auto-reply message in queued status
				autoReplyMsg := &Message{
					ConversationID: conv.ID,
					Direction:      MsgDirectionOutbound,
					Type:           MsgTypeText,
					Body:           outOfOfficeMsg,
					Status:         MsgStatusQueued,
				}
				if err := s.repo.CreateMessage(autoReplyMsg); err == nil {
					recipientJID := conv.WaID
					if recipientJID == "" {
						cleanUser := strings.TrimPrefix(phone, "+")
						recipientJID = cleanUser + "@s.whatsapp.net"
					}
					_ = tasks.EnqueueOutboundMessage(s.asynqClient, tasks.OutboundPayload{
						DeviceID:     payload.DeviceID,
						RecipientJID: recipientJID,
						MessageID:    autoReplyMsg.ID,
						Type:         MsgTypeText,
						Body:         outOfOfficeMsg,
					})
					logger.Info("inbox.service: triggered out-of-office auto-reply",
						zap.Uint("conversation_id", conv.ID),
						zap.String("recipient", recipientJID),
					)
				}
			}
		}
	}

	// Broadcast live SSE event to all connected dashboard and inbox clients
	sse.PublishGlobal("message:inbound", map[string]interface{}{
		"conversation_id": conv.ID,
		"device_id":       payload.DeviceID,
		"wa_msg_id":       payload.WaMsgID,
		"sender":          payload.Sender,
	})

	return nil
}

// SendManualMessage sends an outbound message to a contact, creating a conversation if needed,
// recording the message with the sender's user ID, and enqueuing it via Asynq.
func (s *Service) SendManualMessage(ctx context.Context, senderID uint, deviceID uint, contactID uint, waID string, text string) error {
	// 1. Find or create conversation for device + contact
	conv, err := s.repo.FindConversationByWaID(waID)
	if err != nil {
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return fmt.Errorf("inbox.service: find conv by wa_id: %w", err)
		}
		var custID *uint
		if id, err := s.repo.FindCustomerIDByContactID(contactID); err == nil {
			custID = id
		}
		conv = &Conversation{
			DeviceID:   deviceID,
			ContactID:  contactID,
			CustomerID: custID,
			Status:     ConvStatusUnassigned,
			WaID:       waID,
		}
		if err := s.repo.CreateConversation(conv); err != nil {
			return fmt.Errorf("inbox.service: create manual conversation: %w", err)
		}
	} else if conv.CustomerID == nil {
		if id, err := s.repo.FindCustomerIDByContactID(contactID); err == nil && id != nil {
			conv.CustomerID = id
			_ = s.repo.UpdateConversation(conv)
		}
	}

	// 2. Create message in "queued" state
	msg := &Message{
		ConversationID: conv.ID,
		SenderID:       &senderID,
		Direction:      MsgDirectionOutbound,
		Type:           MsgTypeText,
		Body:           text,
		Status:         MsgStatusQueued,
	}
	if err := s.repo.CreateMessage(msg); err != nil {
		return fmt.Errorf("inbox.service: create manual message: %w", err)
	}

	// 3. Update conversation last message timestamp
	_ = s.repo.UpdateLastMessageAt(conv.ID, time.Now(), false)

	// 4. Enqueue outbound message task via Asynq
	if err := tasks.EnqueueOutboundMessage(s.asynqClient, tasks.OutboundPayload{
		DeviceID:     deviceID,
		RecipientJID: waID,
		MessageID:    msg.ID,
		Type:         MsgTypeText,
		Body:         text,
	}); err != nil {
		return fmt.Errorf("inbox.service: enqueue manual outbound message: %w", err)
	}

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
