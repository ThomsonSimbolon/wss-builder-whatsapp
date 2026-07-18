package tasks

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/pkg/logger"
	"go.mau.fi/whatsmeow/types"
	"go.uber.org/zap"
)

// TypeMessageOutbound is the Asynq task type for sending outgoing WhatsApp messages.
const TypeMessageOutbound = "message:outbound"

// OutboundPayload is the JSON payload for the outbound message task.
// Enqueued by internal/inbox.Service when a CS agent replies to a conversation.
type OutboundPayload struct {
	DeviceID     uint   `json:"device_id"`
	RecipientJID string `json:"recipient_jid"` // e.g. "628123456789@s.whatsapp.net"
	MessageID    uint   `json:"message_id"`    // DB ID of the Message record (for status update)
	Type         string `json:"type"`          // "text" | "image" | "document" | "audio"
	Body         string `json:"body,omitempty"`
	MediaURL     string `json:"media_url,omitempty"`
}

// DeviceSenderIface defines what the outbound handler needs from the device domain.
// Implemented by internal/device.Manager.
type DeviceSenderIface interface {
	SendMessage(ctx context.Context, deviceID uint, recipientJID types.JID, text string) error
	// Phase 2: SendFile(ctx, deviceID, recipientJID, data, mimeType, filename) error
}

// MessageStatusUpdaterIface lets the outbound handler update message delivery status.
// Implemented by internal/inbox.Repository or Service.
type MessageStatusUpdaterIface interface {
	UpdateMessageStatus(ctx context.Context, messageID uint, status string, failReason string) error
}

// OutboundDeps holds dependencies for the outbound task handler.
type OutboundDeps struct {
	DeviceSender  DeviceSenderIface
	StatusUpdater MessageStatusUpdaterIface
}

// HandleMessageOutbound is the Asynq task handler that sends a WhatsApp message.
//
// sendMessageSafely() is the hook point for anti-ban rate limiting (Phase 2).
// Currently it calls the sender directly. In Phase 2, wrap this function with
// a rate limiter (token bucket per device) before the actual send call.
func HandleMessageOutbound(deps *OutboundDeps) asynq.HandlerFunc {
	return func(ctx context.Context, t *asynq.Task) error {
		var p OutboundPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("message:outbound: unmarshal: %w: %w", err, asynq.SkipRetry)
		}

		logger.Debug("worker: sending outbound message",
			zap.Uint("device_id", p.DeviceID),
			zap.String("recipient", p.RecipientJID),
			zap.Uint("message_id", p.MessageID),
		)

		if err := sendMessageSafely(ctx, p, deps); err != nil {
			// Update message status to "failed" in DB
			if deps.StatusUpdater != nil {
				_ = deps.StatusUpdater.UpdateMessageStatus(ctx, p.MessageID, "failed", err.Error())
			}
			return fmt.Errorf("message:outbound: send: %w", err)
		}

		// Update message status to "sent"
		if deps.StatusUpdater != nil {
			_ = deps.StatusUpdater.UpdateMessageStatus(ctx, p.MessageID, "sent", "")
		}

		return nil
	}
}

// sendMessageSafely is the hook point for anti-ban protection and rate limiting.
//
// ┌─────────────────────────────────────────────────────────────────┐
// │  PLACEHOLDER — Phase 2 Rate Limiting Hook                      │
// │                                                                 │
// │  To add rate limiting / anti-ban in Phase 2:                   │
// │  1. Instantiate a token bucket per deviceID in deps.           │
// │  2. Call deps.RateLimiter.Wait(ctx, deviceID) here.            │
// │  3. Add random jitter (e.g. 1-5s) before the actual send.      │
// │  4. Track daily message count per device.                      │
// └─────────────────────────────────────────────────────────────────┘
func sendMessageSafely(ctx context.Context, p OutboundPayload, deps *OutboundDeps) error {
	if deps.DeviceSender == nil {
		return fmt.Errorf("device sender not initialised")
	}

	recipientJID, err := types.ParseJID(p.RecipientJID)
	if err != nil {
		return fmt.Errorf("parse recipient jid %q: %w: %w", p.RecipientJID, err, asynq.SkipRetry)
	}

	switch p.Type {
	case "text", "":
		return deps.DeviceSender.SendMessage(ctx, p.DeviceID, recipientJID, p.Body)
	default:
		// Phase 2: handle image, document, audio via SendFile
		return fmt.Errorf("unsupported message type %q (media support coming in Phase 2)", p.Type)
	}
}
