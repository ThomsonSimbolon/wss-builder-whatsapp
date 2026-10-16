package tasks

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/pkg/logger"
	"github.com/wss-builder/backend/pkg/sse"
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
	Type         string `json:"type"`          // "text" | "image" | "document" | "audio" | "video"
	Body         string `json:"body,omitempty"`
	MediaURL     string `json:"media_url,omitempty"`
}

// DeviceSenderIface defines what the outbound handler needs from the device domain.
// Implemented by internal/device.Manager.
type DeviceSenderIface interface {
	SendMessage(ctx context.Context, deviceID uint, recipientJID types.JID, text string) error
	SendMedia(ctx context.Context, deviceID uint, recipientJID types.JID, data []byte, mediaType, mimeType, filename, caption string) error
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
			// Update status to "failed" only when retries are exhausted or non-retryable
			retried, _ := asynq.GetRetryCount(ctx)
			maxRetry, _ := asynq.GetMaxRetry(ctx)
			if retried >= maxRetry || errors.Is(err, asynq.SkipRetry) {
				if deps.StatusUpdater != nil {
					friendlyReason := mapFriendlyOutboundError(err)
					_ = deps.StatusUpdater.UpdateMessageStatus(ctx, p.MessageID, "failed", friendlyReason)
					sse.PublishGlobal("message:outbound", map[string]interface{}{
						"message_id": p.MessageID,
						"device_id":  p.DeviceID,
						"status":     "failed",
					})
				}
			}
			return fmt.Errorf("message:outbound: send: %w", err)
		}

		// Update message status to "sent"
		if deps.StatusUpdater != nil {
			_ = deps.StatusUpdater.UpdateMessageStatus(ctx, p.MessageID, "sent", "")
			sse.PublishGlobal("message:outbound", map[string]interface{}{
				"message_id": p.MessageID,
				"device_id":  p.DeviceID,
				"status":     "sent",
			})
		}

		return nil
	}
}

// mapFriendlyOutboundError converts raw technical error messages to human-friendly text
func mapFriendlyOutboundError(err error) string {
	if err == nil {
		return ""
	}
	errMsg := strings.ToLower(err.Error())
	switch {
	case strings.Contains(errMsg, "not connected"):
		return "Perangkat WhatsApp sedang terputus. Silakan sambungkan kembali perangkat Anda."
	case strings.Contains(errMsg, "parse recipient jid") || strings.Contains(errMsg, "invalid jid"):
		return "Format nomor tujuan WhatsApp tidak valid."
	case strings.Contains(errMsg, "unsupported message type"):
		return "Format media pesan belum didukung."
	case strings.Contains(errMsg, "device sender not initialised"):
		return "Layanan pengiriman WhatsApp sedang tidak siap."
	case strings.Contains(errMsg, "timeout"):
		return "Koneksi ke WhatsApp melebihi batas waktu (timeout)."
	default:
		return "Gagal mengirim pesan ke WhatsApp. Silakan periksa koneksi perangkat Anda."
	}
}

// resolveMediaFile loads media bytes from a local file path or remote URL.
func resolveMediaFile(mediaURL string) ([]byte, string, string, error) {
	if mediaURL == "" {
		return nil, "", "", errors.New("media url is empty")
	}

	// 1. Remote HTTP/HTTPS URL
	if strings.HasPrefix(mediaURL, "http://") || strings.HasPrefix(mediaURL, "https://") {
		client := &http.Client{Timeout: 30 * time.Second}
		resp, err := client.Get(mediaURL)
		if err != nil {
			return nil, "", "", fmt.Errorf("fetch remote media: %w", err)
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			return nil, "", "", fmt.Errorf("fetch remote media status: %d", resp.StatusCode)
		}

		data, err := io.ReadAll(resp.Body)
		if err != nil {
			return nil, "", "", fmt.Errorf("read remote media body: %w", err)
		}

		filename := filepath.Base(resp.Request.URL.Path)
		mimeType := resp.Header.Get("Content-Type")
		if mimeType == "" || mimeType == "application/octet-stream" {
			mimeType = http.DetectContentType(data)
		}

		return data, mimeType, filename, nil
	}

	// 2. Local uploads path
	cleanURL := strings.TrimPrefix(mediaURL, "/")
	data, err := os.ReadFile(cleanURL)
	if err != nil {
		// Try prepend ./uploads if only filename or relative path
		data, err = os.ReadFile(filepath.Join("uploads", filepath.Base(cleanURL)))
		if err != nil {
			return nil, "", "", fmt.Errorf("read local media file %q: %w", mediaURL, err)
		}
	}

	filename := filepath.Base(cleanURL)
	mimeType := http.DetectContentType(data)

	return data, mimeType, filename, nil
}

// sendMessageSafely is the hook point for anti-ban protection and rate limiting.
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
	case "image", "document", "audio", "video":
		data, mimeType, filename, err := resolveMediaFile(p.MediaURL)
		if err != nil {
			return fmt.Errorf("resolve media %s: %w: %w", p.MediaURL, err, asynq.SkipRetry)
		}
		return deps.DeviceSender.SendMedia(ctx, p.DeviceID, recipientJID, data, p.Type, mimeType, filename, p.Body)
	default:
		return fmt.Errorf("unsupported message type %q", p.Type)
	}
}
