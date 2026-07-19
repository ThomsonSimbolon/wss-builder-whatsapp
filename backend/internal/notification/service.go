package notification

import (
	"context"
	"errors"
	"fmt"

	"gorm.io/gorm"
)

// Service contains business logic for notifications.
type Service struct {
	repo *Repository
}

// NewService creates a new notification service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// ListForUser returns paginated notifications for the authenticated user.
func (s *Service) ListForUser(userID uint, onlyUnread bool, page, perPage int) ([]Notification, int64, error) {
	if page < 1 { page = 1 }
	if perPage < 1 || perPage > 100 { perPage = 20 }
	return s.repo.ListForUser(userID, onlyUnread, page, perPage)
}

// MarkRead marks a specific notification as read.
// Returns ErrNotFound if the notification doesn't belong to the user.
func (s *Service) MarkRead(notifID, userID uint) error {
	if err := s.repo.MarkRead(notifID, userID); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return fmt.Errorf("notification.service: mark read: %w", err)
	}
	return nil
}

// MarkAllRead marks all notifications for a user as read.
func (s *Service) MarkAllRead(userID uint) error {
	if err := s.repo.MarkAllRead(userID); err != nil {
		return fmt.Errorf("notification.service: mark all read: %w", err)
	}
	return nil
}

// CreateSystemNotification creates a notification for all admin users for device-level events.
// Implements tasks.NotificationCreatorIface.
func (s *Service) CreateSystemNotification(_ context.Context, notifType string, refID uint, refType string) error {
	title, body := notifTitle(notifType, refID)

	adminIDs, err := s.repo.FindAdminUserIDs()
	if err != nil {
		return fmt.Errorf("notification.service: get admin ids: %w", err)
	}

	if len(adminIDs) == 0 {
		return nil // No admins to notify
	}

	notifs := make([]Notification, 0, len(adminIDs))
	for _, adminID := range adminIDs {
		notifs = append(notifs, Notification{
			UserID:  adminID,
			Type:    notifType,
			Title:   title,
			Body:    body,
			IsRead:  false,
			RefID:   &refID,
			RefType: refType,
		})
	}

	if err := s.repo.BulkCreate(notifs); err != nil {
		return fmt.Errorf("notification.service: bulk create: %w", err)
	}

	return nil
}

// notifTitle returns a human-readable title and body for a notification type.
func notifTitle(notifType string, refID uint) (title, body string) {
	switch notifType {
	case TypeDeviceLogout:
		return "Device Disconnected", fmt.Sprintf("Device #%d has been logged out from WhatsApp. Please re-scan the QR code.", refID)
	case TypeQRExpired:
		return "QR Code Expired", fmt.Sprintf("QR code for device #%d has expired. Please generate a new one.", refID)
	case TypeQueueFailed:
		return "Message Queue Failed", fmt.Sprintf("A message in the queue for device #%d has failed to send.", refID)

	// === ANTI-BAN NOTIFICATIONS (Fase 4) ===
	case TypeDailyLimitWarning:
		return "⚠️ Daily Limit Warning", fmt.Sprintf("Device #%d has reached 80%% of its daily message limit. Consider pausing campaigns.", refID)
	case TypeDailyLimitReached:
		return "🚫 Daily Limit Reached", fmt.Sprintf("Device #%d has reached its daily message limit. All campaigns using this device have been paused.", refID)
	case TypeBanSignalDetected:
		return "🚨 BAN SIGNAL DETECTED", fmt.Sprintf("Device #%d has triggered a WhatsApp ban signal. Campaign has been paused immediately to prevent further damage. Please check the device status.", refID)
	case TypeHighFailedRatio:
		return "⚠️ High Failed Message Ratio", fmt.Sprintf("Device #%d has a high failed message ratio (>15%%). Campaign has been paused for safety review.", refID)
	case TypeCampaignPaused:
		return "📋 Campaign Paused", fmt.Sprintf("A campaign using device #%d has been paused by the anti-ban system.", refID)
	case TypeCooldownActive:
		return "⏰ Cooldown Period Active", fmt.Sprintf("Cannot start new campaign for device #%d. Please wait for the cooldown period (30 minutes) to expire.", refID)
	// === END ANTI-BAN NOTIFICATIONS ===

	default:
		return "System Notification", fmt.Sprintf("Notification for device #%d", refID)
	}
}

// ─── Sentinel errors ──────────────────────────────────────────────────────────

var ErrNotFound = errors.New("notification not found")
