package settings

import (
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
	"gorm.io/gorm"
)

// Handler handles HTTP requests for the settings domain.
type Handler struct {
	svc *Service
}

// NewHandler creates a new settings handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{
		svc: svc,
	}
}

// Helper to log user activities easily.
func (h *Handler) audit(c *gin.Context, action, target string) {
	userID := middleware.GetUserID(c)
	if userID == 0 {
		return
	}

	ip := c.ClientIP()
	ua := c.Request.UserAgent()

	h.svc.LogActivity(userID, "", action, target, ip, ua)
}

// ─── Request DTOs ─────────────────────────────────────────────────────────────

type createAPIKeyRequest struct {
	Name string `json:"name" binding:"required,min=2,max=100"`
}

type updateWebhookRequest struct {
	URL      string   `json:"url" binding:"required,url"`
	Secret   string   `json:"secret"`
	IsActive bool     `json:"is_active"`
	Events   []string `json:"events" binding:"required"`
}

type testWebhookRequest struct {
	URL    string `json:"url" binding:"required,url"`
	Secret string `json:"secret"`
}

// ─── API Key Handlers ────────────────────────────────────────────────────────

// ListAPIKeys lists all metadata for active API keys.
func (h *Handler) ListAPIKeys(c *gin.Context) {
	keys, err := h.svc.ListAPIKeys()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, keys)
}

// CreateAPIKey creates and returns a new API key.
func (h *Handler) CreateAPIKey(c *gin.Context) {
	var req createAPIKeyRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	rawKey, err := h.svc.CreateAPIKey(req.Name)
	if err != nil {
		response.InternalError(c)
		return
	}

	h.audit(c, "CREATE_API_KEY", "Key Name: "+req.Name)

	response.Created(c, gin.H{
		"key":  rawKey,
		"name": req.Name,
	})
}

// DeleteAPIKey revokes/deletes an existing API key.
func (h *Handler) DeleteAPIKey(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		response.BadRequest(c, "Invalid API key ID")
		return
	}

	if err := h.svc.DeleteAPIKey(uint(id)); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "API Key")
			return
		}
		response.InternalError(c)
		return
	}

	h.audit(c, "REVOKE_API_KEY", "Key ID: "+idStr)

	response.Success(c, gin.H{"message": "API key successfully revoked"})
}

// ─── Webhook Handlers ─────────────────────────────────────────────────────────

// GetWebhook returns the current webhook setup.
func (h *Handler) GetWebhook(c *gin.Context) {
	w, err := h.svc.GetWebhook()
	if err != nil {
		response.InternalError(c)
		return
	}

	eventsList := []string{}
	if w.Events != "" {
		eventsList = strings.Split(w.Events, ",")
	}

	response.Success(c, gin.H{
		"url":       w.URL,
		"secret":    w.Secret,
		"is_active": w.IsActive,
		"events":    eventsList,
	})
}

// UpdateWebhook updates settings for the webhook.
func (h *Handler) UpdateWebhook(c *gin.Context) {
	var req updateWebhookRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	eventsStr := strings.Join(req.Events, ",")
	if err := h.svc.UpdateWebhook(req.URL, req.Secret, eventsStr, req.IsActive); err != nil {
		response.InternalError(c)
		return
	}

	h.audit(c, "UPDATE_WEBHOOK", "URL: "+req.URL)

	response.Success(c, gin.H{"message": "Webhook settings successfully updated"})
}

// TestWebhook tests a webhook URL target using custom or provided secret.
func (h *Handler) TestWebhook(c *gin.Context) {
	var req testWebhookRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	if err := h.svc.TestWebhook(req.URL, req.Secret); err != nil {
		response.BadRequest(c, err.Error())
		return
	}

	response.Success(c, gin.H{"message": "Test webhook successfully dispatched"})
}

// ─── Audit Log Handlers ────────────────────────────────────────────────────────

// ListAuditLogs returns a paginated lists of audit trails.
func (h *Handler) ListAuditLogs(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 10
	}

	logs, total, err := h.svc.ListAuditLogs(page, limit)
	if err != nil {
		response.InternalError(c)
		return
	}

	response.SuccessList(c, logs, response.Meta{
		Page:    page,
		PerPage: limit,
		Total:   total,
	})
}

// ─── Business Hours Handlers ─────────────────────────────────────────────────

// GetBusinessHours returns current business hours configuration.
func (h *Handler) GetBusinessHours(c *gin.Context) {
	bh, err := h.svc.GetBusinessHours()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, bh)
}

// UpdateBusinessHours updates business hours schedule and auto-reply configuration.
func (h *Handler) UpdateBusinessHours(c *gin.Context) {
	var bh BusinessHourSetting
	if err := c.ShouldBindJSON(&bh); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	if err := h.svc.UpdateBusinessHours(&bh); err != nil {
		response.InternalError(c)
		return
	}

	h.audit(c, "UPDATE_BUSINESS_HOURS", "Active: "+strconv.FormatBool(bh.IsAutoReplyActive))
	response.Success(c, bh)
}

// TestBusinessHours evaluates whether the current moment or a provided time is within business hours.
func (h *Handler) TestBusinessHours(c *gin.Context) {
	withinHours, msg, err := h.svc.IsWithinBusinessHours(time.Now())
	if err != nil {
		response.InternalError(c)
		return
	}

	response.Success(c, gin.H{
		"is_within_hours":       withinHours,
		"out_of_office_message": msg,
		"server_time":           time.Now().Format(time.RFC3339),
	})
}

// ─── Auto Assignment Handlers ────────────────────────────────────────────────

// GetAutoAssignment returns current auto assignment configuration.
func (h *Handler) GetAutoAssignment(c *gin.Context) {
	aa, err := h.svc.GetAutoAssignment()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, aa)
}

// UpdateAutoAssignment updates configuration for chat auto assignment.
func (h *Handler) UpdateAutoAssignment(c *gin.Context) {
	var aa AutoAssignmentSetting
	if err := c.ShouldBindJSON(&aa); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	if err := h.svc.UpdateAutoAssignment(&aa); err != nil {
		response.InternalError(c)
		return
	}

	h.audit(c, "UPDATE_AUTO_ASSIGNMENT", "Strategy: "+aa.Strategy)
	response.Success(c, aa)
}

