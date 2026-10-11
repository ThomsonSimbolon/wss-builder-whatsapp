package tasks

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/internal/settings"
	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
)

// TypeMessageInbound is the Asynq task type for processing incoming WhatsApp messages.
const TypeMessageInbound = "message:inbound"

// InboundPayload is the JSON payload for the inbound message task.
// Populated by device.Manager.onMessage() when a WhatsApp message event arrives.
type InboundPayload struct {
	DeviceID  uint   `json:"device_id"`
	WaMsgID   string `json:"wa_msg_id"`
	Sender    string `json:"sender"`    // WhatsApp JID of the sender
	Chat      string `json:"chat"`      // WhatsApp JID of the chat
	Timestamp int64  `json:"timestamp"` // Unix timestamp
	Body      string `json:"body"`      // Message text content
	Type      string `json:"type"`      // Message type (text, image, document, etc.)
}

// InboundDeps holds dependencies injected into the inbound task handler.
// Pass nil-safe implementations — the handler checks for nil.
type InboundDeps struct {
	// InboxService is the service responsible for creating/updating conversations and messages.
	// Set by the server wiring once the inbox module is ready.
	// Using an interface so this package doesn't create an import cycle with internal/inbox.
	InboxService InboxServiceIface
}

// InboxServiceIface defines what the inbound handler needs from the inbox domain.
// Implemented by internal/inbox.Service.
type InboxServiceIface interface {
	ProcessInboundMessage(ctx context.Context, payload InboundPayload) error
}

// HandleMessageInbound is the Asynq task handler for inbound WhatsApp messages.
// It parses the payload and delegates to the inbox service.
func HandleMessageInbound(deps *InboundDeps) asynq.HandlerFunc {
	return func(ctx context.Context, t *asynq.Task) error {
		var p InboundPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			// Non-retryable: bad payload means the producer has a bug
			return fmt.Errorf("message:inbound: unmarshal payload: %w: %w", err, asynq.SkipRetry)
		}

		logger.Debug("worker: processing inbound message",
			zap.Uint("device_id", p.DeviceID),
			zap.String("wa_msg_id", p.WaMsgID),
			zap.String("sender", p.Sender),
		)

		if deps.InboxService == nil {
			// InboxService not yet wired — this should not happen in production
			logger.Warn("worker: inbound handler: InboxService is nil, dropping message",
				zap.String("wa_msg_id", p.WaMsgID))
			return nil
		}

		if err := deps.InboxService.ProcessInboundMessage(ctx, p); err != nil {
			return fmt.Errorf("message:inbound: process: %w", err)
		}

		// Trigger webhook event
		if settings.GlobalService != nil {
			settings.GlobalService.TriggerWebhook("message:inbound", p)
		}

		return nil
	}
}
