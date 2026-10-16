package device

import (
	"time"

	"gorm.io/gorm"
)

// Status constants for device connection state.
const (
	StatusDisconnected = "disconnected"
	StatusConnecting   = "connecting"
	StatusConnected    = "connected"
	StatusLoggedOut    = "logged_out"
)

// Anti-ban configuration defaults
const (
	DefaultDailyLimit = 50 // Default max messages per day per device
	MaxDailyLimit    = 200
)

// Device represents a WhatsApp multi-device connection managed by the platform.
// whatsmeow stores its own session data in tables prefixed with `whatsmeow_`
// via SQLStore — these are managed automatically by the whatsmeow library.
type Device struct {
	gorm.Model

	Name       string  `gorm:"not null;size:255"              json:"name"`
	Phone      string  `gorm:"uniqueIndex;size:20"            json:"phone"`   // E.164 format, set after QR scan
	JID        string  `gorm:"column:jid;index;size:100"      json:"jid"`     // WhatsApp JID, e.g. 628123456789@s.whatsapp.net
	Status     string  `gorm:"not null;default:'disconnected';size:20" json:"status"` // See Status constants
	AssignedTo *uint   `gorm:"index"                          json:"assigned_to,omitempty"` // FK → users.id

	// whatsmeow internal device ID (from whatsmeow SQLStore) — used to reload client on restart.
	// This is the whatsmeow device store primary key, stored as a string (JID form).
	WaMeowID string `gorm:"index;size:100" json:"wa_meow_id,omitempty"`

	// Anti-ban fields (Fase 2)
	DailyLimit        int       `gorm:"not null;default:50" json:"daily_limit"`          // Max messages per day
	ConnectedAt       time.Time `gorm:"type:datetime"      json:"connected_at"`          // First connection date (for warmup)
	WarmupLevel       int       `gorm:"not null;default:1" json:"warmup_level"`          // 1=new, 2=learning, 3=stable
	TotalMessagesSent int       `gorm:"not null;default:0" json:"total_messages_sent"`   // Lifetime counter

	// Phase 2: LastHeartbeatAt *time.Time
	// Phase 2: BatteryLevel   *int
	// Phase 2: IsHealthy       bool
	// Phase 3: BackupSessionAt *time.Time
}

// TableName overrides the default GORM table name.
func (Device) TableName() string { return "devices" }

// IsConnected returns true if the device has an active WhatsApp connection.
func (d *Device) IsConnected() bool {
	return d.Status == StatusConnected
}

// GetEffectiveDailyLimit returns the daily limit based on warmup level
func (d *Device) GetEffectiveDailyLimit() int {
	if d.DailyLimit <= 0 {
		return DefaultDailyLimit
	}
	if d.DailyLimit > MaxDailyLimit {
		return MaxDailyLimit
	}
	return d.DailyLimit
}

// GetWarmupDailyLimit returns the daily limit based on warmup level (days since connected)
func (d *Device) GetWarmupDailyLimit() int {
	if d.ConnectedAt.IsZero() {
		return 20 // New device: start conservative
	}

	daysActive := time.Since(d.ConnectedAt).Hours() / 24

	switch {
	case daysActive < 7:
		return 20   // Week 1: max 20 messages/day
	case daysActive < 14:
		return 50   // Week 2: max 50 messages/day
	case daysActive < 30:
		return 100  // Month 1: max 100 messages/day
	default:
		return d.GetEffectiveDailyLimit() // Use configured limit
	}
}

// DeviceInfo is a minimal subset of device info needed for anti-ban calculations.
type DeviceInfo struct {
	ID                uint
	DailyLimit        int
	ConnectedAt       time.Time
	WarmupLevel       int
	TotalMessagesSent int
}

// GetWarmupDailyLimit returns the daily limit based on warmup level (days since connected)
func (di *DeviceInfo) GetWarmupDailyLimit() int {
	if di.ConnectedAt.IsZero() {
		return 20 // New device: start conservative
	}

	daysActive := time.Since(di.ConnectedAt).Hours() / 24

	switch {
	case daysActive < 7:
		return 20   // Week 1: max 20 messages/day
	case daysActive < 14:
		return 50   // Week 2: max 50 messages/day
	case daysActive < 30:
		return 100  // Month 1: max 100 messages/day
	default:
		if di.DailyLimit <= 0 {
			return DefaultDailyLimit
		}
		if di.DailyLimit > MaxDailyLimit {
			return MaxDailyLimit
		}
		return di.DailyLimit
	}
}

// CalculateWarmupLevel returns dynamic warmup level (1: new, 2: learning, 3: mature) based on days connected.
func (d *Device) CalculateWarmupLevel() int {
	if d.ConnectedAt.IsZero() {
		return 1
	}
	days := time.Since(d.ConnectedAt).Hours() / 24
	if days >= 30 {
		return 3
	} else if days >= 7 {
		return 2
	}
	return 1
}

// CalculateWarmupLevel returns dynamic warmup level for DeviceInfo.
func (di *DeviceInfo) CalculateWarmupLevel() int {
	if di.ConnectedAt.IsZero() {
		return 1
	}
	days := time.Since(di.ConnectedAt).Hours() / 24
	if days >= 30 {
		return 3
	} else if days >= 7 {
		return 2
	}
	return 1
}
