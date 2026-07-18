package analytics

// DeviceAnalytics aggregates WhatsApp device connection statistics.
type DeviceAnalytics struct {
	TotalDevices      int     `json:"totalDevices"`
	ConnectedCount   int     `json:"connectedCount"`
	DisconnectedCount int     `json:"disconnectedCount"`
	UptimePercentage  float64 `json:"uptimePercentage"`
	DisconnectEvents  int     `json:"disconnectEvents"` // count of devices that changed to disconnected in last 7 days
}

// CSAgentStats holds per-agent customer service performance metrics.
type CSAgentStats struct {
	AgentID            uint    `json:"agentId"`
	AgentName          string  `json:"agentName"`
	TotalConversations int     `json:"totalConversations"`
	ResolvedCount      int     `json:"resolvedCount"`
	OpenCount          int     `json:"openCount"`
	AvgResponseTimeSec float64 `json:"avgResponseTimeSeconds"`
	ResolutionRate     float64 `json:"resolutionRate"` // (resolved / total) * 100
}

// ResponseTimeAnalytics aggregates message response time statistics.
type ResponseTimeAnalytics struct {
	AvgSeconds    float64      `json:"avgSeconds"`
	MedianSeconds float64      `json:"medianSeconds"`
	P90Seconds    float64      `json:"p90Seconds"`
	P95Seconds    float64      `json:"p95Seconds"`
	TotalMessages int          `json:"totalMessages"`
	DailyTrend    []DailyTrend `json:"dailyTrend"`
}

// DailyTrend represents response time metrics for a single day.
type DailyTrend struct {
	Date       string  `json:"date"`        // format: "2006-01-02"
	AvgSeconds float64 `json:"avgSeconds"`  // average response time in seconds for the day
	Count      int     `json:"messageCount"` // number of messages used to compute the day's average
}

// CampaignAnalytics aggregates campaign broadcast statistics.
type CampaignAnalytics struct {
	TotalCampaigns  int     `json:"totalCampaigns"`
	ActiveCampaigns int     `json:"activeCampaigns"`
	TotalSent      int     `json:"totalSent"`
	TotalFailed    int     `json:"totalFailed"`
	DeliveryRate   float64 `json:"deliveryRate"` // (sent / total) * 100
}
