package device

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

const (
	qrKeyPrefix = "device:qr:" // Redis key for QR codes
	qrTTL       = 60 * time.Second
)

// Service contains business logic for device management.
type Service struct {
	repo    *Repository
	manager *Manager
	redis   *redis.Client
}

// NewService creates a new device service.
func NewService(repo *Repository, manager *Manager, redis *redis.Client) *Service {
	return &Service{repo: repo, manager: manager, redis: redis}
}

// ─── DTOs ─────────────────────────────────────────────────────────────────────

type CreateDeviceInput struct {
	Name string
}

type QRStatusResult struct {
	Status  string `json:"status"`   // "pending" | "scanned" | "expired"
	QRCode  string `json:"qr_code,omitempty"` // base64 QR string, present while pending
}

// ─── Service methods ──────────────────────────────────────────────────────────

// List returns all devices.
func (s *Service) List(status string) ([]Device, error) {
	return s.repo.List(status)
}

// GetByID returns a device by ID.
func (s *Service) GetByID(id uint) (*Device, error) {
	dev, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("device.service: get: %w", err)
	}
	return dev, nil
}

// Create registers a new device in the system (no WA connection yet).
func (s *Service) Create(input CreateDeviceInput) (*Device, error) {
	dev := &Device{
		Name:   input.Name,
		Status: StatusDisconnected,
	}
	if err := s.repo.Create(dev); err != nil {
		return nil, fmt.Errorf("device.service: create: %w", err)
	}
	return dev, nil
}

// Delete soft-deletes a device and disconnects its WhatsApp session.
func (s *Service) Delete(id uint) error {
	dev, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return fmt.Errorf("device.service: delete: find: %w", err)
	}

	// Attempt to gracefully log out from WhatsApp
	if dev.Status == StatusConnected {
		if err := s.manager.Logout(id); err != nil {
			logger.Warn("device.service: delete: logout error (continuing)", zap.Error(err))
		}
	}

	if err := s.repo.SoftDelete(id); err != nil {
		return fmt.Errorf("device.service: delete: %w", err)
	}
	return nil
}

// StartQR initiates the WhatsApp QR login process for a device.
// Stores the latest QR code in Redis with a TTL so the frontend can poll for it.
// Returns immediately; QR updates happen asynchronously via the channel.
func (s *Service) StartQR(ctx context.Context, deviceID uint) error {
	// Verify device exists
	dev, err := s.repo.FindByID(deviceID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return fmt.Errorf("device.service: start qr: %w", err)
	}

	if dev.Status == StatusConnected {
		return ErrAlreadyConnected
	}

	_ = s.repo.UpdateStatus(deviceID, StatusConnecting)

	qrChan, cancelQR, err := s.manager.GenerateQR(ctx, deviceID)
	if err != nil {
		_ = s.repo.UpdateStatus(deviceID, StatusDisconnected)
		return fmt.Errorf("device.service: start qr: %w", err)
	}

	// Background goroutine: stores each QR update in Redis for polling.
	// The manager sends "__scanned__" as a sentinel when QR scan succeeds,
	// which we catch to immediately update Redis status to "scanned" before
	// the 60s TTL would have expired on the old pending payload.
	go func() {
		defer cancelQR() // ensure pending client is cleaned up when channel closes
		for qrCode := range qrChan {
			key := qrKeyPrefix + fmt.Sprintf("%d", deviceID)

			if qrCode == "__scanned__" {
				// QR was scanned — overwrite Redis immediately with "scanned" status.
				// Keep a short TTL (30s) so the frontend can read it before it vanishes.
				scanned, _ := json.Marshal(map[string]interface{}{"status": "scanned"})
				if err := s.redis.Set(context.Background(), key, scanned, 30*time.Second).Err(); err != nil {
					logger.Error("device.service: redis set scanned", zap.Error(err))
				}
				return // channel will close shortly; exit goroutine early
			}

			payload := map[string]interface{}{
				"status":  "pending",
				"qr_code": qrCode,
				"expires": time.Now().Add(qrTTL).Unix(),
			}
			data, _ := json.Marshal(payload)
			if err := s.redis.Set(context.Background(), key, data, qrTTL).Err(); err != nil {
				logger.Error("device.service: redis set qr", zap.Error(err))
			}
		}
	}()

	return nil
}

// GetQRStatus polls Redis for the current QR status of a device.
func (s *Service) GetQRStatus(deviceID uint) (*QRStatusResult, error) {
	key := qrKeyPrefix + fmt.Sprintf("%d", deviceID)
	data, err := s.redis.Get(context.Background(), key).Bytes()
	if err != nil {
		if errors.Is(err, redis.Nil) {
			// Check if device is already connected (QR was scanned)
			dev, dbErr := s.repo.FindByID(deviceID)
			if dbErr == nil && dev.Status == StatusConnected {
				return &QRStatusResult{Status: "scanned"}, nil
			}
			return &QRStatusResult{Status: "expired"}, nil
		}
		return nil, fmt.Errorf("device.service: get qr status: %w", err)
	}

	var result QRStatusResult
	if err := json.Unmarshal(data, &result); err != nil {
		return nil, fmt.Errorf("device.service: parse qr status: %w", err)
	}

	return &result, nil
}

// Logout disconnects the device from WhatsApp.
func (s *Service) Logout(deviceID uint) error {
	_, err := s.repo.FindByID(deviceID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return fmt.Errorf("device.service: logout: %w", err)
	}

	if err := s.manager.Logout(deviceID); err != nil {
		return fmt.Errorf("device.service: logout: %w", err)
	}
	return nil
}

// Restart restarts the WhatsApp session for a device.
func (s *Service) Restart(deviceID uint) error {
	_, err := s.repo.FindByID(deviceID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return fmt.Errorf("device.service: restart: %w", err)
	}

	if err := s.manager.Restart(deviceID); err != nil {
		_ = s.repo.UpdateStatus(deviceID, StatusDisconnected)
		return fmt.Errorf("device.service: restart: %w", err)
	}
	return nil
}

// ─── Sentinel errors ──────────────────────────────────────────────────────────

var ErrNotFound        = errors.New("device not found")
var ErrAlreadyConnected = errors.New("device is already connected")
