package antiban

import (
	"context"
	"fmt"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"github.com/wss-builder/backend/internal/device"
	"github.com/wss-builder/backend/pkg/response"
	"gorm.io/gorm"
)

// === ANTI-BAN TYPES ===

// DeviceAntiBanStatus represents the anti-ban status of a single device.
type DeviceAntiBanStatus struct {
	DeviceID       uint    `json:"device_id"`
	DeviceName     string  `json:"device_name"`
	Status         string  `json:"status"`
	DailySent      int     `json:"daily_sent"`
	DailyLimit     int     `json:"daily_limit"`
	Available      int     `json:"available"`
	UsagePercent   float64 `json:"usage_percent"`
	WarmupLevel    int     `json:"warmup_level"`
	DaysConnected  int     `json:"days_connected"`
	RiskLevel      string  `json:"risk_level"` // "low", "medium", "high", "critical"
}

// AntiBanOverview is the response for the anti-ban dashboard.
type AntiBanOverview struct {
	Devices         []DeviceAntiBanStatus `json:"devices"`
	TotalDevices    int                  `json:"total_devices"`
	SafeDevices     int                  `json:"safe_devices"`
	WarningDevices  int                  `json:"warning_devices"`
	CriticalDevices int                  `json:"critical_devices"`
}

// DeviceRepository interface for device data access
type DeviceRepository interface {
	List(status string) ([]device.Device, error)
	FindByID(id uint) (*device.Device, error)
	FindByIDInfo(id uint) (*device.DeviceInfo, error)
}

// Handler handles HTTP requests for anti-ban monitoring.
type Handler struct {
	redis      *redis.Client
	deviceRepo DeviceRepository
}

// NewHandler creates a new anti-ban handler.
func NewHandler(redisClient *redis.Client, deviceRepo DeviceRepository) *Handler {
	return &Handler{
		redis:      redisClient,
		deviceRepo: deviceRepo,
	}
}

// GetOverview returns the anti-ban status overview for all devices.
func (h *Handler) GetOverview(c *gin.Context) {
	if h.deviceRepo == nil {
		response.InternalError(c)
		return
	}

	ctx := context.Background()

	// Get all connected devices
	devices, err := h.deviceRepo.List("connected")
	if err != nil {
		response.InternalError(c)
		return
	}

	overview := AntiBanOverview{
		Devices: make([]DeviceAntiBanStatus, 0, len(devices)),
	}

	for _, d := range devices {
		status := h.getDeviceStatus(ctx, &d)
		overview.Devices = append(overview.Devices, status)

		switch status.RiskLevel {
		case "low":
			overview.SafeDevices++
		case "medium", "high":
			overview.WarningDevices++
		case "critical":
			overview.CriticalDevices++
		}
	}

	overview.TotalDevices = len(devices)
	response.Success(c, overview)
}

// GetDeviceStatus returns the anti-ban status for a specific device.
func (h *Handler) GetDeviceStatus(c *gin.Context) {
	ctx := context.Background()

	var deviceID uint
	if _, err := fmt.Sscanf(c.Param("id"), "%d", &deviceID); err != nil {
		response.BadRequest(c, "invalid device id")
		return
	}

	d, err := h.deviceRepo.FindByID(deviceID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			response.NotFound(c, "Device")
			return
		}
		response.InternalError(c)
		return
	}

	status := h.getDeviceStatus(ctx, d)
	response.Success(c, status)
}

// getDeviceStatus builds the anti-ban status for a device.
func (h *Handler) getDeviceStatus(ctx context.Context, d *device.Device) DeviceAntiBanStatus {
	status := DeviceAntiBanStatus{
		DeviceID:   d.ID,
		DeviceName: d.Name,
		Status:     d.Status,
	}

	// Get device info for limits
	info, err := h.deviceRepo.FindByIDInfo(d.ID)
	if err == nil && info != nil {
		status.DailyLimit = info.GetWarmupDailyLimit()
		status.WarmupLevel = info.CalculateWarmupLevel()
		if !info.ConnectedAt.IsZero() {
			daysConnected := int(time.Since(info.ConnectedAt).Hours() / 24)
			if daysConnected < 0 {
				daysConnected = 0
			}
			status.DaysConnected = daysConnected
		}
	}

	// Get Redis daily counter
	if h.redis != nil {
		key := getDailyKey(d.ID)
		count, err := h.redis.Get(ctx, key).Int()
		if err == nil {
			status.DailySent = count
		}
	}

	// Calculate available quota
	status.Available = status.DailyLimit - status.DailySent
	if status.Available < 0 {
		status.Available = 0
	}

	// Calculate usage percentage
	if status.DailyLimit > 0 {
		status.UsagePercent = float64(status.DailySent) / float64(status.DailyLimit) * 100
	}

	// Determine risk level
	status.RiskLevel = determineRiskLevel(status.DailySent, status.DailyLimit, status.UsagePercent)

	return status
}

// determineRiskLevel determines the risk level based on usage.
func determineRiskLevel(sent, limit int, usagePercent float64) string {
	if limit == 0 {
		return "low"
	}

	// Critical: at or over limit
	if sent >= limit {
		return "critical"
	}

	// High: 80-100% usage
	if usagePercent >= 80 {
		return "high"
	}

	// Medium: 50-80% usage
	if usagePercent >= 50 {
		return "medium"
	}

	return "low"
}

// getDailyKey generates the Redis key for today's daily message counter.
func getDailyKey(deviceID uint) string {
	return fmt.Sprintf("device:%d:daily:%s", deviceID, time.Now().Format("2006-01-02"))
}
