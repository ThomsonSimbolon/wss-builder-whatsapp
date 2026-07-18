package router

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/internal/campaign"
	"github.com/wss-builder/backend/internal/contact"
	"github.com/wss-builder/backend/internal/device"
	"github.com/wss-builder/backend/internal/inbox"
	"github.com/wss-builder/backend/internal/template"
	"github.com/wss-builder/backend/pkg/middleware"
)

// GetDashboardStats returns simplified statistics depending on the authenticated user's role.
func (h *Handlers) GetDashboardStats(c *gin.Context) {
	role := middleware.GetUserRole(c)

	switch role {
	case middleware.RoleAdmin, middleware.RoleCS:
		// ─── ADMIN & CUSTOMER SERVICE DASHBOARD ─────────────────────────────────
		var activeDevices int64
		h.DB.Model(&device.Device{}).Where("status = ?", "connected").Count(&activeDevices)

		var totalContacts int64
		h.DB.Model(&contact.Contact{}).Count(&totalContacts)

		var todayMessages int64
		todayStart := time.Now().Truncate(24 * time.Hour)
		h.DB.Model(&inbox.Message{}).Where("created_at >= ?", todayStart).Count(&todayMessages)

		var runningCampaigns int64
		h.DB.Model(&campaign.Campaign{}).Where("status = ?", "running").Count(&runningCampaigns)

		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"data": gin.H{
				"activeDevices":    activeDevices,
				"totalContacts":    totalContacts,
				"todayMessages":    todayMessages,
				"runningCampaigns": runningCampaigns,
			},
		})

	case middleware.RoleMarketing:
		// ─── MARKETING DASHBOARD ────────────────────────────────────────────────
		var totalContacts int64
		h.DB.Model(&contact.Contact{}).Count(&totalContacts)

		var totalTemplates int64
		h.DB.Model(&template.MessageTemplate{}).Count(&totalTemplates)

		var totalManualMessagesSent int64
		h.DB.Model(&inbox.Message{}).
			Joins("join users on messages.sender_id = users.id").
			Where("messages.direction = ? AND users.role = ?", "outbound", "marketing").
			Count(&totalManualMessagesSent)

		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"data": gin.H{
				"totalContacts":           totalContacts,
				"totalTemplates":          totalTemplates,
				"totalManualMessagesSent": totalManualMessagesSent,
			},
		})

	case middleware.RoleHRD:
		// ─── HRD TEAM ACTIVITY OVERVIEW ─────────────────────────────────────────
		// 1. Daily Messages Activity (last 7 days)
		type DailyActivity struct {
			Date     string `json:"date"`
			Inbound  int    `json:"inbound"`
			Outbound int    `json:"outbound"`
		}
		var rawStats []struct {
			Date      string
			Direction string
			Count     int
		}
		sevenDaysAgo := time.Now().AddDate(0, 0, -6).Truncate(24 * time.Hour)
		h.DB.Table("messages").
			Select("DATE(created_at) as date, direction, COUNT(*) as count").
			Where("created_at >= ?", sevenDaysAgo).
			Group("DATE(created_at), direction").
			Scan(&rawStats)

		activityMap := make(map[string]*DailyActivity)
		for i := 0; i < 7; i++ {
			d := time.Now().AddDate(0, 0, -i).Format("2006-01-02")
			activityMap[d] = &DailyActivity{Date: d}
		}
		for _, stat := range rawStats {
			d := stat.Date
			if len(d) > 10 {
				d = d[:10]
			}
			act, ok := activityMap[d]
			if ok {
				if stat.Direction == "inbound" {
					act.Inbound = stat.Count
				} else {
					act.Outbound = stat.Count
				}
			}
		}

		var dailyMessageActivity []DailyActivity
		for i := 6; i >= 0; i-- {
			d := time.Now().AddDate(0, 0, -i).Format("2006-01-02")
			if act, ok := activityMap[d]; ok {
				dailyMessageActivity = append(dailyMessageActivity, *act)
			}
		}

		// 2. Average SLA CS Response Time
		type CSResponse struct {
			CSName                 string  `json:"csName"`
			AvgResponseTimeSeconds float64 `json:"avgResponseTimeSeconds"`
		}
		var csResponseTimes []CSResponse
		h.DB.Table("messages").
			Select("users.name as cs_name, COALESCE(AVG(messages.response_time), 0) as avg_response_time_seconds").
			Joins("join users on messages.sender_id = users.id").
			Where("messages.direction = ? AND messages.response_time IS NOT NULL AND users.role = ?", "outbound", "cs").
			Group("users.id, users.name").
			Scan(&csResponseTimes)

		// 3. Marketing Activity (contacts created and manual messages sent)
		type MarketingAct struct {
			MarketingName   string `json:"marketingName"`
			ContactsCreated int    `json:"contactsCreated"`
			MessagesSent    int    `json:"messagesSent"`
		}
		var marketingUsers []struct {
			ID   uint
			Name string
		}
		h.DB.Table("users").Where("role = ? AND deleted_at IS NULL", "marketing").Select("id, name").Scan(&marketingUsers)

		marketingActivities := make([]MarketingAct, 0)
		for _, u := range marketingUsers {
			var contactsCreated int64
			h.DB.Table("contacts").Where("created_by_id = ? AND deleted_at IS NULL", u.ID).Count(&contactsCreated)

			var messagesSent int64
			h.DB.Table("messages").Where("sender_id = ? AND direction = ? AND deleted_at IS NULL", u.ID, "outbound").Count(&messagesSent)

			marketingActivities = append(marketingActivities, MarketingAct{
				MarketingName:   u.Name,
				ContactsCreated: int(contactsCreated),
				MessagesSent:    int(messagesSent),
			})
		}

		// 4. WhatsApp Device connection status
		type DeviceStatus struct {
			DeviceName  string `json:"deviceName"`
			IsConnected bool   `json:"isConnected"`
			Phone       string `json:"phone"`
		}
		var devices []struct {
			Name   string
			Status string
			Phone  *string
		}
		h.DB.Table("devices").Where("deleted_at IS NULL").Select("name, status, phone").Scan(&devices)

		deviceStatuses := make([]DeviceStatus, 0)
		for _, d := range devices {
			phoneStr := ""
			if d.Phone != nil {
				phoneStr = *d.Phone
			}
			deviceStatuses = append(deviceStatuses, DeviceStatus{
				DeviceName:  d.Name,
				IsConnected: strings.ToLower(d.Status) == "connected",
				Phone:       phoneStr,
			})
		}

		c.JSON(http.StatusOK, gin.H{
			"success": true,
			"data": gin.H{
				"dailyMessageActivity": dailyMessageActivity,
				"csResponseTimes":      csResponseTimes,
				"marketingActivities":  marketingActivities,
				"deviceStatuses":       deviceStatuses,
			},
		})

	default:
		c.JSON(http.StatusForbidden, gin.H{
			"success": false,
			"error":   "Forbidden role",
		})
	}
}
