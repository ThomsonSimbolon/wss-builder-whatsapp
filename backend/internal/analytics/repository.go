package analytics

import (
	"sort"
	"time"

	"github.com/wss-builder/backend/internal/campaign"
	"github.com/wss-builder/backend/internal/device"
	"github.com/wss-builder/backend/internal/inbox"
	"github.com/wss-builder/backend/internal/user"
	"gorm.io/gorm"
)

// Repository handles database queries for analytics data.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new analytics repository instance.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// GetDeviceAnalytics returns aggregated device connection statistics.
func (r *Repository) GetDeviceAnalytics() (*DeviceAnalytics, error) {
	var analytics DeviceAnalytics

	// Total devices
	var total int64
	if err := r.db.Model(&device.Device{}).Count(&total).Error; err != nil {
		return nil, err
	}
	analytics.TotalDevices = int(total)

	// Connected count
	var connected int64
	if err := r.db.Model(&device.Device{}).Where("status = ?", device.StatusConnected).Count(&connected).Error; err != nil {
		return nil, err
	}
	analytics.ConnectedCount = int(connected)

	// Disconnected count
	var disconnected int64
	if err := r.db.Model(&device.Device{}).Where("status = ?", device.StatusDisconnected).Count(&disconnected).Error; err != nil {
		return nil, err
	}
	analytics.DisconnectedCount = int(disconnected)

	// Uptime percentage
	if analytics.TotalDevices > 0 {
		analytics.UptimePercentage = float64(analytics.ConnectedCount) / float64(analytics.TotalDevices) * 100
	}

	// Disconnect events in the last 7 days
	sevenDaysAgo := time.Now().AddDate(0, 0, -7)
	var events int64
	if err := r.db.Model(&device.Device{}).
		Where("status = ? AND updated_at >= ?", device.StatusDisconnected, sevenDaysAgo).
		Count(&events).Error; err != nil {
		return nil, err
	}
	analytics.DisconnectEvents = int(events)

	return &analytics, nil
}

// GetCSAgentStats returns per-agent CS performance statistics.
func (r *Repository) GetCSAgentStats() ([]CSAgentStats, error) {
	// Get all CS agents (role = cs)
	var csAgents []struct {
		ID   uint
		Name string
	}
	if err := r.db.Table("users").
		Select("id, name").
		Where("role = ? AND deleted_at IS NULL", user.RoleCS).
		Scan(&csAgents).Error; err != nil {
		return nil, err
	}

	stats := make([]CSAgentStats, 0, len(csAgents))

	for _, agent := range csAgents {
		var stat CSAgentStats
		stat.AgentID = agent.ID
		stat.AgentName = agent.Name

		// Total conversations assigned to this agent
		var total int64
		if err := r.db.Model(&inbox.Conversation{}).
			Where("assigned_to = ?", agent.ID).
			Count(&total).Error; err != nil {
			return nil, err
		}
		stat.TotalConversations = int(total)

		// Resolved count
		var resolved int64
		if err := r.db.Model(&inbox.Conversation{}).
			Where("assigned_to = ? AND status = ?", agent.ID, inbox.ConvStatusResolved).
			Count(&resolved).Error; err != nil {
			return nil, err
		}
		stat.ResolvedCount = int(resolved)

		// Open (assigned but not resolved) count
		var open int64
		if err := r.db.Model(&inbox.Conversation{}).
			Where("assigned_to = ? AND status = ?", agent.ID, inbox.ConvStatusAssigned).
			Count(&open).Error; err != nil {
			return nil, err
		}
		stat.OpenCount = int(open)

		// Average response time from outbound messages sent by this agent
		var avgRT float64
		r.db.Table("messages").
			Select("COALESCE(AVG(response_time), 0)").
			Where("sender_id = ? AND direction = ? AND response_time IS NOT NULL", agent.ID, inbox.MsgDirectionOutbound).
			Scan(&avgRT)
		stat.AvgResponseTimeSec = avgRT

		// Resolution rate
		if stat.TotalConversations > 0 {
			stat.ResolutionRate = float64(stat.ResolvedCount) / float64(stat.TotalConversations) * 100
		}

		stats = append(stats, stat)
	}

	return stats, nil
}

// GetResponseTimeAnalytics returns response time statistics including avg, median, P90, P95, and daily trend.
func (r *Repository) GetResponseTimeAnalytics(days int) (*ResponseTimeAnalytics, error) {
	var analytics ResponseTimeAnalytics

	since := time.Now().AddDate(0, 0, -days)

	// Load all response_time values for the period
	var responseTimes []int
	rows, err := r.db.Table("messages").
		Select("response_time").
		Where("direction = ? AND response_time IS NOT NULL AND created_at >= ?", inbox.MsgDirectionInbound, since).
		Rows()
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var rt int
		if err := rows.Scan(&rt); err != nil {
			return nil, err
		}
		responseTimes = append(responseTimes, rt)
	}
	analytics.TotalMessages = len(responseTimes)

	if analytics.TotalMessages > 0 {
		// Average
		var sum float64
		for _, rt := range responseTimes {
			sum += float64(rt)
		}
		analytics.AvgSeconds = sum / float64(analytics.TotalMessages)

		// Sort for percentile calculations
		sort.Ints(responseTimes)
		n := len(responseTimes)

		// Median
		if n%2 == 0 {
			analytics.MedianSeconds = float64(responseTimes[n/2-1]+responseTimes[n/2]) / 2
		} else {
			analytics.MedianSeconds = float64(responseTimes[n/2])
		}

		// P90 (index = 90th percentile)
		p90Idx := int(float64(n) * 0.90)
		if p90Idx >= n {
			p90Idx = n - 1
		}
		analytics.P90Seconds = float64(responseTimes[p90Idx])

		// P95
		p95Idx := int(float64(n) * 0.95)
		if p95Idx >= n {
			p95Idx = n - 1
		}
		analytics.P95Seconds = float64(responseTimes[p95Idx])
	}

	// Daily trend
	type dailyRow struct {
		Date       string
		AvgSeconds float64
		Count      int
	}
	var dailyRows []dailyRow
	if err := r.db.Table("messages").
		Select("DATE(created_at) as date, COALESCE(AVG(response_time), 0) as avg_seconds, COUNT(*) as count").
		Where("direction = ? AND response_time IS NOT NULL AND created_at >= ?", inbox.MsgDirectionInbound, since).
		Group("DATE(created_at)").
		Order("date ASC").
		Scan(&dailyRows).Error; err != nil {
		return nil, err
	}

	analytics.DailyTrend = make([]DailyTrend, 0, len(dailyRows))
	for _, row := range dailyRows {
		// Trim timestamp suffix if present
		date := row.Date
		if len(date) > 10 {
			date = date[:10]
		}
		analytics.DailyTrend = append(analytics.DailyTrend, DailyTrend{
			Date:       date,
			AvgSeconds: row.AvgSeconds,
			Count:      row.Count,
		})
	}

	return &analytics, nil
}

// GetCampaignAnalytics returns aggregated campaign statistics.
func (r *Repository) GetCampaignAnalytics() (*CampaignAnalytics, error) {
	var analytics CampaignAnalytics

	// Total campaigns
	var total int64
	if err := r.db.Model(&campaign.Campaign{}).Count(&total).Error; err != nil {
		return nil, err
	}
	analytics.TotalCampaigns = int(total)

	// Active campaigns (scheduled or running)
	var active int64
	if err := r.db.Model(&campaign.Campaign{}).
		Where("status IN (?, ?)", campaign.StatusScheduled, campaign.StatusRunning).
		Count(&active).Error; err != nil {
		return nil, err
	}
	analytics.ActiveCampaigns = int(active)

	// Sum sent and failed from all campaigns
	var totals struct {
		Sent   int
		Failed int
	}
	if err := r.db.Model(&campaign.Campaign{}).
		Select("COALESCE(SUM(sent), 0) as sent, COALESCE(SUM(failed), 0) as failed").
		Scan(&totals).Error; err != nil {
		return nil, err
	}
	analytics.TotalSent = totals.Sent
	analytics.TotalFailed = totals.Failed

	// Delivery rate: sent / total * 100
	totalMessages := analytics.TotalSent + analytics.TotalFailed
	if totalMessages > 0 {
		analytics.DeliveryRate = float64(analytics.TotalSent) / float64(totalMessages) * 100
	}

	return &analytics, nil
}
