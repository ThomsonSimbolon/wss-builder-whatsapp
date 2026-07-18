package analytics

import (
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/response"
)

// Handler handles HTTP requests for analytics endpoints.
type Handler struct {
	svc *Service
}

// NewHandler creates a new analytics handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// GetDeviceAnalytics returns device connection statistics.
func (h *Handler) GetDeviceAnalytics(c *gin.Context) {
	stats, err := h.svc.GetDeviceStats()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, stats)
}

// GetCSAnalytics returns per-agent CS performance statistics.
func (h *Handler) GetCSAnalytics(c *gin.Context) {
	stats, err := h.svc.GetCSStats()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, stats)
}

// GetResponseTimeAnalytics returns message response time statistics.
// Query params:
//   - days: number of past days to analyze (default: 7, max: 90)
func (h *Handler) GetResponseTimeAnalytics(c *gin.Context) {
	days := 7
	if daysStr := c.Query("days"); daysStr != "" {
		if parsed, err := strconv.Atoi(daysStr); err == nil && parsed > 0 {
			days = parsed
			if days > 90 {
				days = 90 // cap at 90 days
			}
		}
	}

	stats, err := h.svc.GetResponseTimeStats(days)
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, stats)
}

// GetCampaignAnalytics returns campaign broadcast statistics.
func (h *Handler) GetCampaignAnalytics(c *gin.Context) {
	stats, err := h.svc.GetCampaignStats()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, stats)
}
