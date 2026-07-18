package device

import (
	"gorm.io/gorm"
)

// Status constants for device connection state.
const (
	StatusDisconnected = "disconnected"
	StatusConnecting   = "connecting"
	StatusConnected    = "connected"
	StatusLoggedOut    = "logged_out"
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
