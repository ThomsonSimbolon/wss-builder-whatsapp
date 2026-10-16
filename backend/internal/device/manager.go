package device

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"database/sql"
	"github.com/hibiken/asynq"
	"modernc.org/sqlite"
	"github.com/wss-builder/backend/internal/worker/tasks"
	"github.com/wss-builder/backend/pkg/logger"
	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/store/sqlstore"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	waLog "go.mau.fi/whatsmeow/util/log"
	"go.uber.org/zap"
	"google.golang.org/protobuf/proto"
	"gorm.io/gorm"
)

func init() {
	sql.Register("sqlite3", &sqlite.Driver{})
	sqlite.RegisterConnectionHook(func(conn sqlite.ExecQuerierContext, dsn string) error {
		_, err := conn.ExecContext(context.Background(), "PRAGMA foreign_keys = ON", nil)
		return err
	})
}

// Manager manages the pool of active whatsmeow clients (one per device).
// It is a singleton initialised once at startup.
type Manager struct {
	mu             sync.RWMutex
	clients        map[uint]*whatsmeow.Client // deviceID → connected client
	pendingClients map[uint]*whatsmeow.Client // deviceID → pending QR client (not yet logged in)
	store          *sqlstore.Container        // whatsmeow persistent SQL store
	repo           *Repository
	asynqCli       *asynq.Client
	db             *gorm.DB
}

// singleton instance
var (
	managerOnce     sync.Once
	managerInstance *Manager
)

// InitManager creates and returns the global DeviceManager singleton.
// Must be called once at application startup with a valid SQL DSN for whatsmeow's store.
func InitManager(dsn string, repo *Repository, asynqCli *asynq.Client, db *gorm.DB) (*Manager, error) {
	var initErr error

	managerOnce.Do(func() {
		// whatsmeow SQLStore uses its own internal DB connection for session data.
		// Tables are created automatically by whatsmeow (prefixed with `whatsmeow_`).
		//
		// DSN parameters explained:
		//   _pragma=foreign_keys(1)  — enforce FK constraints
		//   _busy_timeout=5000       — wait up to 5s before returning SQLITE_BUSY;
		//                              without this, concurrent goroutines in whatsmeow
		//                              immediately fail when the DB is locked, causing
		//                              "database is locked (5)" errors on app state
		//                              mutations and message identity saves.
		//   _journal_mode=WAL        — Write-Ahead Logging allows concurrent reads
		//                              while a write is in progress, reducing contention.
		waLogger := waLog.Stdout("whatsmeow", "WARN", true)
		dbPath := os.Getenv("WHATSMEOW_DB_PATH")
		if dbPath == "" {
			dbPath = "whatsmeow.db"
		}
		if dir := filepath.Dir(dbPath); dir != "." && dir != "" {
			_ = os.MkdirAll(dir, 0755)
		}
		waDSN := fmt.Sprintf("file:%s?_pragma=foreign_keys(1)&_busy_timeout=5000&_journal_mode=WAL", dbPath)
		container, err := sqlstore.New(context.Background(), "sqlite3", waDSN, waLogger)
		if err != nil {
			initErr = fmt.Errorf("device.manager: init sqlstore: %w", err)
			return
		}

		managerInstance = &Manager{
			clients:        make(map[uint]*whatsmeow.Client),
			pendingClients: make(map[uint]*whatsmeow.Client),
			store:          container,
			repo:           repo,
			asynqCli:       asynqCli,
			db:             db,
		}
	})

	return managerInstance, initErr
}

// GetManager returns the global DeviceManager instance.
// Panics if InitManager has not been called.
func GetManager() *Manager {
	if managerInstance == nil {
		panic("device.Manager: InitManager() must be called before GetManager()")
	}
	return managerInstance
}

// RestoreAll loads all known devices from the repository and reconnects their
// whatsmeow clients. Called at startup after InitManager.
func (m *Manager) RestoreAll() {
	devices, err := m.repo.ListAllForStartup()
	if err != nil {
		logger.Error("device.manager: restore all: list devices failed", zap.Error(err))
		return
	}

	for _, dev := range devices {
		if err := m.connectExistingDevice(dev.ID, dev.WaMeowID); err != nil {
			logger.Warn("device.manager: restore: failed to reconnect device",
				zap.Uint("device_id", dev.ID), zap.Error(err))
			_ = m.repo.UpdateStatus(dev.ID, StatusDisconnected)
		}
	}
}

// GetClient returns the whatsmeow client for a given device ID.
// Returns nil if the device is not connected.
func (m *Manager) GetClient(deviceID uint) *whatsmeow.Client {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.clients[deviceID]
}

// GenerateQR creates a new whatsmeow device store entry and starts the QR pairing process.
// The QR code channel sends QR strings; the caller stores them in Redis for polling.
// Returns a channel of QR codes and a cancel function to stop the process.
func (m *Manager) GenerateQR(ctx context.Context, deviceID uint) (<-chan string, func(), error) {
	// ── Disconnect any stale pending QR client for this device ─────────────
	// Without this, clicking QR multiple times creates competing WhatsApp
	// sessions from the same IP, which causes WhatsApp to reject all of them.
	m.mu.Lock()
	if old, ok := m.pendingClients[deviceID]; ok {
		logger.Info("device.manager: disconnecting stale pending QR client",
			zap.Uint("device_id", deviceID))
		old.Disconnect()
		// Delete the orphaned SQLite store entry to prevent ghost device accumulation.
		// WhatsApp bans repeated registrations from the same IP if many unused entries exist.
		if old.Store != nil && old.Store.ID != nil {
			if err := old.Store.Delete(context.Background()); err != nil {
				logger.Warn("device.manager: failed to delete stale device store",
					zap.Uint("device_id", deviceID), zap.Error(err))
			}
		}
		delete(m.pendingClients, deviceID)
	}
	m.mu.Unlock()

	// Create a fresh device store entry (no existing JID — this is a new login)
	deviceStore := m.store.NewDevice()

	client := whatsmeow.NewClient(deviceStore, waLog.Stdout("Client", "WARN", true))

	qrChan, err := client.GetQRChannel(ctx)
	if err != nil {
		return nil, nil, fmt.Errorf("device.manager: get qr channel: %w", err)
	}

	if err := client.Connect(); err != nil {
		return nil, nil, fmt.Errorf("device.manager: connect for qr: %w", err)
	}

	// Track this client as pending so it can be cleaned up if QR is regenerated
	m.mu.Lock()
	m.pendingClients[deviceID] = client
	m.mu.Unlock()

	qrStrings := make(chan string, 5)

	go func() {
		defer close(qrStrings)
		for evt := range qrChan {
			switch evt.Event {
			case "code":
				qrStrings <- evt.Code
			case "success":
				// QR was scanned successfully — promote to active client
				jid := client.Store.ID
				phone := jid.User
				waMeowID := jid.String()

				m.mu.Lock()
				m.clients[deviceID] = client
				delete(m.pendingClients, deviceID) // no longer pending
				m.mu.Unlock()

				_ = m.repo.UpdateJIDAndPhone(deviceID, jid.String(), "+"+phone, waMeowID)
				m.registerEventHandlers(deviceID, client)

				// Notify the service goroutine that scan succeeded so it can
				// update Redis immediately (without waiting for TTL to expire).
				qrStrings <- "__scanned__"

				logger.Info("device.manager: QR scan successful",
					zap.Uint("device_id", deviceID), zap.String("jid", jid.String()))
			case "timeout":
				// QR expired — disconnect and delete the orphaned store entry.
				// Not deleting it causes ghost registrations that trigger WhatsApp rate-limiting.
				client.Disconnect()
				if client.Store != nil && client.Store.ID != nil {
					if err := client.Store.Delete(context.Background()); err != nil {
						logger.Warn("device.manager: failed to delete timed-out device store",
							zap.Uint("device_id", deviceID), zap.Error(err))
					}
				}
				m.mu.Lock()
				delete(m.pendingClients, deviceID)
				m.mu.Unlock()
				logger.Warn("device.manager: QR expired", zap.Uint("device_id", deviceID))
				m.enqueuNotifyQRExpired(deviceID)
			}
		}
	}()

	cancel := func() {
		m.mu.Lock()
		// Check if QR scan already succeeded and this client was promoted to active.
		// If so, do NOT disconnect — disconnecting here would immediately tear down
		// a freshly paired WhatsApp session, causing repeated connect/disconnect cycles
		// that lead to WhatsApp IP rate-limiting ("Tidak dapat menautkan perangkat").
		_, alreadyActive := m.clients[deviceID]
		delete(m.pendingClients, deviceID)
		m.mu.Unlock()

		if alreadyActive {
			// QR scan succeeded: client is already managed by m.clients.
			// Nothing to clean up here — leave the active session intact.
			logger.Info("device.manager: cancelQR skipped disconnect — client already active",
				zap.Uint("device_id", deviceID))
			return
		}

		// QR was never successfully scanned (cancelled or timed out before success).
		// Safe to disconnect and clean up the orphaned store entry.
		if client.IsConnected() {
			client.Disconnect()
		}
		if client.Store != nil && client.Store.ID != nil && !client.IsLoggedIn() {
			if err := client.Store.Delete(context.Background()); err != nil {
				logger.Warn("device.manager: failed to delete cancelled device store",
					zap.Uint("device_id", deviceID), zap.Error(err))
			}
		}
	}

	return qrStrings, cancel, nil
}

// Logout disconnects the WhatsApp session for a device and marks it as logged out.
func (m *Manager) Logout(deviceID uint) error {
	client := m.GetClient(deviceID)
	if client != nil && client.IsLoggedIn() {
		if err := client.Logout(context.Background()); err != nil {
			logger.Warn("device.manager: logout: whatsmeow logout error",
				zap.Uint("device_id", deviceID), zap.Error(err))
		}
		client.Disconnect()
	}

	m.mu.Lock()
	delete(m.clients, deviceID)
	m.mu.Unlock()

	return m.repo.UpdateStatus(deviceID, StatusLoggedOut)
}

// Restart disconnects and reconnects the whatsmeow client for a device.
// The device must already have a valid session (WaMeowID set).
func (m *Manager) Restart(deviceID uint) error {
	dev, err := m.repo.FindByID(deviceID)
	if err != nil {
		return fmt.Errorf("device.manager: restart: %w", err)
	}

	if dev.WaMeowID == "" {
		return fmt.Errorf("device.manager: restart: device has no active session — scan QR first")
	}

	// Disconnect existing client if any
	if existing := m.GetClient(deviceID); existing != nil {
		existing.Disconnect()
		m.mu.Lock()
		delete(m.clients, deviceID)
		m.mu.Unlock()
	}

	_ = m.repo.UpdateStatus(deviceID, StatusConnecting)

	return m.connectExistingDevice(deviceID, dev.WaMeowID)
}

// SendMessage sends a text message through the device's WhatsApp client.
// This is the internal method called by the Asynq outbound worker via sendMessageSafely().
func (m *Manager) SendMessage(ctx context.Context, deviceID uint, recipientJID types.JID, text string) error {
	client := m.GetClient(deviceID)
	if client == nil || !client.IsConnected() {
		return fmt.Errorf("device.manager: send message: device %d is not connected", deviceID)
	}

	_, err := client.SendMessage(ctx, recipientJID, &waE2E.Message{
		Conversation: proto.String(text),
	})
	if err != nil {
		return fmt.Errorf("device.manager: send message: %w", err)
	}

	return nil
}

// SendMedia sends a media message (image, document, audio, video) through the device's WhatsApp client.
func (m *Manager) SendMedia(ctx context.Context, deviceID uint, recipientJID types.JID, data []byte, mediaType, mimeType, filename, caption string) error {
	client := m.GetClient(deviceID)
	if client == nil || !client.IsConnected() {
		return fmt.Errorf("device.manager: send media: device %d is not connected", deviceID)
	}

	var waMediaType whatsmeow.MediaType
	switch mediaType {
	case "image":
		waMediaType = whatsmeow.MediaImage
	case "audio":
		waMediaType = whatsmeow.MediaAudio
	case "video":
		waMediaType = whatsmeow.MediaVideo
	case "document":
		fallthrough
	default:
		waMediaType = whatsmeow.MediaDocument
	}

	uploaded, err := client.Upload(ctx, data, waMediaType)
	if err != nil {
		return fmt.Errorf("device.manager: upload media: %w", err)
	}

	msg := &waE2E.Message{}
	switch mediaType {
	case "image":
		msg.ImageMessage = &waE2E.ImageMessage{
			URL:           proto.String(uploaded.URL),
			DirectPath:    proto.String(uploaded.DirectPath),
			MediaKey:      uploaded.MediaKey,
			Mimetype:      proto.String(mimeType),
			Caption:       proto.String(caption),
			FileEncSHA256: uploaded.FileEncSHA256,
			FileSHA256:    uploaded.FileSHA256,
			FileLength:    proto.Uint64(uint64(len(data))),
		}
	case "audio":
		msg.AudioMessage = &waE2E.AudioMessage{
			URL:           proto.String(uploaded.URL),
			DirectPath:    proto.String(uploaded.DirectPath),
			MediaKey:      uploaded.MediaKey,
			Mimetype:      proto.String(mimeType),
			FileEncSHA256: uploaded.FileEncSHA256,
			FileSHA256:    uploaded.FileSHA256,
			FileLength:    proto.Uint64(uint64(len(data))),
		}
	case "video":
		msg.VideoMessage = &waE2E.VideoMessage{
			URL:           proto.String(uploaded.URL),
			DirectPath:    proto.String(uploaded.DirectPath),
			MediaKey:      uploaded.MediaKey,
			Mimetype:      proto.String(mimeType),
			Caption:       proto.String(caption),
			FileEncSHA256: uploaded.FileEncSHA256,
			FileSHA256:    uploaded.FileSHA256,
			FileLength:    proto.Uint64(uint64(len(data))),
		}
	case "document":
		fallthrough
	default:
		if filename == "" {
			filename = "file"
		}
		msg.DocumentMessage = &waE2E.DocumentMessage{
			URL:           proto.String(uploaded.URL),
			DirectPath:    proto.String(uploaded.DirectPath),
			MediaKey:      uploaded.MediaKey,
			Mimetype:      proto.String(mimeType),
			FileName:      proto.String(filename),
			Title:         proto.String(filename),
			Caption:       proto.String(caption),
			FileEncSHA256: uploaded.FileEncSHA256,
			FileSHA256:    uploaded.FileSHA256,
			FileLength:    proto.Uint64(uint64(len(data))),
		}
	}

	_, err = client.SendMessage(ctx, recipientJID, msg)
	if err != nil {
		return fmt.Errorf("device.manager: send media: %w", err)
	}

	return nil
}

// SendFile sends a media message (image, document, audio) through the device's WhatsApp client.
func (m *Manager) SendFile(ctx context.Context, deviceID uint, recipientJID types.JID, data []byte, mimeType, filename string) error {
	return m.SendMedia(ctx, deviceID, recipientJID, data, "document", mimeType, filename, "")
}

// ─── Private helpers ──────────────────────────────────────────────────────────

// connectExistingDevice restores a whatsmeow client from an existing SQLStore device entry.
func (m *Manager) connectExistingDevice(deviceID uint, waMeowID string) error {
	jid, err := types.ParseJID(waMeowID)
	if err != nil {
		return fmt.Errorf("device.manager: parse jid %q: %w", waMeowID, err)
	}

	deviceStore, err := m.store.GetDevice(context.Background(), jid)
	if err != nil {
		return fmt.Errorf("device.manager: get device store: %w", err)
	}
	if deviceStore == nil {
		return fmt.Errorf("device.manager: device store not found for jid %s", waMeowID)
	}

	client := whatsmeow.NewClient(deviceStore, waLog.Stdout("Client", "WARN", true))

	if err := client.Connect(); err != nil {
		return fmt.Errorf("device.manager: connect: %w", err)
	}

	m.mu.Lock()
	m.clients[deviceID] = client
	m.mu.Unlock()

	_ = m.repo.UpdateStatus(deviceID, StatusConnected)
	m.registerEventHandlers(deviceID, client)

	return nil
}

// registerEventHandlers attaches event handlers to a whatsmeow client.
// Events dispatch work to Asynq workers to avoid blocking the event loop.
func (m *Manager) registerEventHandlers(deviceID uint, client *whatsmeow.Client) {
	client.AddEventHandler(func(evt interface{}) {
		switch v := evt.(type) {
		case *events.Message:
			m.onMessage(deviceID, v)
		case *events.Connected:
			logger.Info("device.manager: event: connected", zap.Uint("device_id", deviceID))
			_ = m.repo.UpdateStatus(deviceID, StatusConnected)
		case *events.Disconnected:
			logger.Warn("device.manager: event: disconnected", zap.Uint("device_id", deviceID))
			m.mu.RLock()
			currentClient, exists := m.clients[deviceID]
			m.mu.RUnlock()
			if !exists || currentClient != client {
				// Client already replaced or disconnected cleanly, ignore stale event
				return
			}
			dev, err := m.repo.FindByID(deviceID)
			if err == nil && dev.Status == StatusLoggedOut {
				// Device was intentionally logged out, do not reconnect
				return
			}
			_ = m.repo.UpdateStatus(deviceID, StatusDisconnected)
			m.enqueueReconnect(deviceID)
		case *events.LoggedOut:
			logger.Warn("device.manager: event: logged out", zap.Uint("device_id", deviceID))
			_ = m.repo.UpdateStatus(deviceID, StatusLoggedOut)
			m.mu.Lock()
			delete(m.clients, deviceID)
			m.mu.Unlock()
			m.enqueueDeviceLogoutNotification(deviceID)
		default:
			_ = v
		}
	})
}

// extractMessageContent extracts human-readable text and message type from waE2E.Message.
func extractMessageContent(raw *waE2E.Message) (msgType string, body string) {
	if raw == nil {
		return "text", ""
	}

	if raw.Conversation != nil && *raw.Conversation != "" {
		return "text", *raw.Conversation
	}
	if ext := raw.GetExtendedTextMessage(); ext != nil && ext.GetText() != "" {
		return "text", ext.GetText()
	}
	if img := raw.GetImageMessage(); img != nil {
		caption := img.GetCaption()
		if caption == "" {
			caption = "[Gambar]"
		}
		return "image", caption
	}
	if doc := raw.GetDocumentMessage(); doc != nil {
		caption := doc.GetCaption()
		if caption == "" {
			caption = doc.GetFileName()
			if caption == "" {
				caption = "[Dokumen]"
			}
		}
		return "document", caption
	}
	if aud := raw.GetAudioMessage(); aud != nil {
		return "audio", "[Pesan Suara]"
	}
	if vid := raw.GetVideoMessage(); vid != nil {
		caption := vid.GetCaption()
		if caption == "" {
			caption = "[Video]"
		}
		return "video", caption
	}

	return "text", ""
}

// onMessage enqueues an Asynq task to process an inbound WhatsApp message.
func (m *Manager) onMessage(deviceID uint, msg *events.Message) {
	if msg.Info.IsFromMe {
		return // skip messages we sent ourselves
	}
	if msg.Message == nil {
		return
	}

	msgType, body := extractMessageContent(msg.Message)

	payload := tasks.InboundPayload{
		DeviceID:  deviceID,
		WaMsgID:   msg.Info.ID,
		Sender:    msg.Info.Sender.String(),
		Chat:      msg.Info.Chat.String(),
		Timestamp: msg.Info.Timestamp.Unix(),
		Body:      body,
		Type:      msgType,
	}

	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		logger.Error("device.manager: marshal inbound message payload failed",
			zap.Uint("device_id", deviceID), zap.Error(err))
		return
	}

	task := asynq.NewTask(tasks.TypeMessageInbound, payloadBytes)
	if _, err := m.asynqCli.Enqueue(task, asynq.MaxRetry(3), asynq.Timeout(30*time.Second)); err != nil {
		logger.Error("device.manager: enqueue inbound message failed",
			zap.Uint("device_id", deviceID), zap.Error(err))
	}
}

// enqueueReconnect enqueues an Asynq task to reconnect a disconnected device.
func (m *Manager) enqueueReconnect(deviceID uint) {
	payload := fmt.Sprintf(`{"device_id":%d}`, deviceID)
	task := asynq.NewTask(tasks.TypeDeviceReconnect, []byte(payload),
		asynq.ProcessIn(5*time.Second), // wait 5s before reconnect attempt
		asynq.MaxRetry(5),
	)
	if _, err := m.asynqCli.Enqueue(task); err != nil {
		logger.Error("device.manager: enqueue reconnect failed",
			zap.Uint("device_id", deviceID), zap.Error(err))
	}
}

// enqueueDeviceLogoutNotification enqueues a notification job for admin users.
func (m *Manager) enqueueDeviceLogoutNotification(deviceID uint) {
	payload := fmt.Sprintf(`{"device_id":%d,"type":"device_logout"}`, deviceID)
	task := asynq.NewTask(tasks.TypeNotificationCreate, []byte(payload))
	if _, err := m.asynqCli.Enqueue(task); err != nil {
		logger.Error("device.manager: enqueue logout notification failed",
			zap.Uint("device_id", deviceID), zap.Error(err))
	}
}

// enqueuNotifyQRExpired enqueues a notification for expired QR code.
func (m *Manager) enqueuNotifyQRExpired(deviceID uint) {
	payload := fmt.Sprintf(`{"device_id":%d,"type":"qr_expired"}`, deviceID)
	task := asynq.NewTask(tasks.TypeNotificationCreate, []byte(payload))
	if _, err := m.asynqCli.Enqueue(task); err != nil {
		logger.Error("device.manager: enqueue qr expired notification failed",
			zap.Uint("device_id", deviceID), zap.Error(err))
	}
}
