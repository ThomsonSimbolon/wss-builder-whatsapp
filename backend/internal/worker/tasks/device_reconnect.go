package tasks

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
)

// TypeDeviceReconnect is the Asynq task type for reconnecting a disconnected device.
const TypeDeviceReconnect = "device:reconnect"

// TypeNotificationCreate is the Asynq task type for creating system notifications.
const TypeNotificationCreate = "notification:create"

// ReconnectPayload is the JSON payload for the device reconnect task.
type ReconnectPayload struct {
	DeviceID uint `json:"device_id"`
}

// DeviceRestarterIface defines what the reconnect handler needs from the device domain.
type DeviceRestarterIface interface {
	Restart(deviceID uint) error
}

// ReconnectDeps holds dependencies for the device reconnect task handler.
type ReconnectDeps struct {
	DeviceRestarter DeviceRestarterIface
}

// HandleDeviceReconnect is the Asynq task handler for reconnecting a disconnected device.
// Uses exponential backoff via Asynq's built-in retry mechanism (MaxRetry set by producer).
func HandleDeviceReconnect(deps *ReconnectDeps) asynq.HandlerFunc {
	return func(ctx context.Context, t *asynq.Task) error {
		var p ReconnectPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("device:reconnect: unmarshal: %w: %w", err, asynq.SkipRetry)
		}

		logger.Info("worker: attempting device reconnect", zap.Uint("device_id", p.DeviceID))

		if deps.DeviceRestarter == nil {
			return fmt.Errorf("device restarter not initialised")
		}

		if err := deps.DeviceRestarter.Restart(p.DeviceID); err != nil {
			logger.Warn("worker: device reconnect failed — will retry",
				zap.Uint("device_id", p.DeviceID), zap.Error(err))
			return fmt.Errorf("device:reconnect: restart: %w", err)
		}

		logger.Info("worker: device reconnected successfully", zap.Uint("device_id", p.DeviceID))
		return nil
	}
}

// NotificationPayload is the JSON payload for the notification create task.
type NotificationPayload struct {
	DeviceID uint   `json:"device_id"`
	Type     string `json:"type"` // "device_logout" | "qr_expired" | "queue_failed"
}

// NotificationCreatorIface defines what the notification handler needs.
type NotificationCreatorIface interface {
	CreateSystemNotification(ctx context.Context, notifType string, refID uint, refType string) error
}

// NotificationDeps holds dependencies for the notification create task handler.
type NotificationDeps struct {
	NotificationCreator NotificationCreatorIface
}

// HandleNotificationCreate is the Asynq task handler that creates system notifications.
// Triggered by device events (logout, QR expired) and queue failures.
func HandleNotificationCreate(deps *NotificationDeps) asynq.HandlerFunc {
	return func(ctx context.Context, t *asynq.Task) error {
		var p NotificationPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("notification:create: unmarshal: %w: %w", err, asynq.SkipRetry)
		}

		logger.Debug("worker: creating notification",
			zap.String("type", p.Type),
			zap.Uint("device_id", p.DeviceID),
		)

		if deps.NotificationCreator == nil {
			logger.Warn("worker: notification creator not initialised, dropping notification",
				zap.String("type", p.Type))
			return nil
		}

		if err := deps.NotificationCreator.CreateSystemNotification(ctx, p.Type, p.DeviceID, "device"); err != nil {
			return fmt.Errorf("notification:create: %w", err)
		}

		return nil
	}
}

// EnqueueOutboundMessage is a helper to enqueue an outbound message task.
// Called by the inbox service when a CS agent sends a reply.
func EnqueueOutboundMessage(client interface{ Enqueue(*asynq.Task, ...asynq.Option) (*asynq.TaskInfo, error) }, payload OutboundPayload) error {
	data, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("tasks: marshal outbound payload: %w", err)
	}

	task := asynq.NewTask(TypeMessageOutbound, data,
		asynq.Queue("default"),
		asynq.MaxRetry(3),
		asynq.Timeout(30*time.Second),
	)

	if _, err := client.Enqueue(task); err != nil {
		return fmt.Errorf("tasks: enqueue outbound: %w", err)
	}

	return nil
}
