package worker

import (
	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/internal/worker/tasks"
)

// NewServeMux creates the Asynq task router and registers all known task handlers.
// Dependencies (device, inbox, notification services) are injected via the Deps struct.
func NewServeMux(deps Deps) *asynq.ServeMux {
	mux := asynq.NewServeMux()

	// ── Inbound messages ────────────────────────────────────────────────────
	mux.HandleFunc(tasks.TypeMessageInbound,
		tasks.HandleMessageInbound(&tasks.InboundDeps{
			InboxService: deps.InboxService,
		}),
	)

	// ── Outbound messages ────────────────────────────────────────────────────
	mux.HandleFunc(tasks.TypeMessageOutbound,
		tasks.HandleMessageOutbound(&tasks.OutboundDeps{
			DeviceSender:  deps.DeviceSender,
			StatusUpdater: deps.StatusUpdater,
		}),
	)

	// ── Device reconnect ─────────────────────────────────────────────────────
	mux.HandleFunc(tasks.TypeDeviceReconnect,
		tasks.HandleDeviceReconnect(&tasks.ReconnectDeps{
			DeviceRestarter: deps.DeviceRestarter,
		}),
	)

	// ── Notification create ──────────────────────────────────────────────────
	mux.HandleFunc(tasks.TypeNotificationCreate,
		tasks.HandleNotificationCreate(&tasks.NotificationDeps{
			NotificationCreator: deps.NotificationCreator,
		}),
	)

	// ── Campaign process (blast step-by-step state machine) ────────────────
	mux.HandleFunc(tasks.TypeCampaignProcess,
		tasks.HandleCampaignProcess(&tasks.CampaignDeps{
			CampaignService: deps.CampaignService,
		}),
	)

	return mux
}

// Deps groups all service dependencies required by the Asynq worker server.
// Use nil-safe interface values for services not yet wired.
type Deps struct {
	InboxService        tasks.InboxServiceIface
	DeviceSender        tasks.DeviceSenderIface
	StatusUpdater       tasks.MessageStatusUpdaterIface
	DeviceRestarter     tasks.DeviceRestarterIface
	NotificationCreator tasks.NotificationCreatorIface
	CampaignService     tasks.CampaignServiceIface
}
