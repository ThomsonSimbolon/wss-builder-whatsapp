package device

import (
	"context"
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
)

// Handler holds dependencies for device HTTP handlers.
type Handler struct {
	svc *Service
}

// NewHandler creates a new device handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// ─── Request DTOs ─────────────────────────────────────────────────────────────

type createDeviceRequest struct {
	Name string `json:"name" binding:"required,min=2,max=255"`
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

// List godoc
// @Summary     List Devices
// @Description List all registered WhatsApp devices. Admin only.
// @Tags        devices
// @Security    BearerAuth
// @Produce     json
// @Param       status query string false "Filter by status (connected|disconnected|connecting|logged_out)"
// @Success     200 {array} Device
// @Router      /devices [get]
func (h *Handler) List(c *gin.Context) {
	devices, err := h.svc.List(c.Query("status"))
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, devices)
}

// Create godoc
// @Summary     Register Device
// @Description Register a new WhatsApp device slot. Admin only.
// @Tags        devices
// @Security    BearerAuth
// @Accept      json
// @Produce     json
// @Param       body body createDeviceRequest true "Device info"
// @Success     201 {object} Device
// @Failure     422 {object} response.errorResponse
// @Router      /devices [post]
func (h *Handler) Create(c *gin.Context) {
	var req createDeviceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	dev, err := h.svc.Create(CreateDeviceInput{Name: req.Name})
	if err != nil {
		response.InternalError(c)
		return
	}

	response.Created(c, dev)
}

// GetByID godoc
// @Summary     Get Device
// @Description Get device status and details.
// @Tags        devices
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "Device ID"
// @Success     200 {object} Device
// @Failure     404 {object} response.errorResponse
// @Router      /devices/{id} [get]
func (h *Handler) GetByID(c *gin.Context) {
	id, err := parseDeviceID(c)
	if err != nil {
		response.BadRequest(c, "Invalid device ID")
		return
	}

	dev, err := h.svc.GetByID(id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Device")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, dev)
}

// Delete godoc
// @Summary     Remove Device
// @Description Remove a device and disconnect its WhatsApp session. Admin only.
// @Tags        devices
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "Device ID"
// @Success     200 {object} map[string]interface{}
// @Failure     404 {object} response.errorResponse
// @Router      /devices/{id} [delete]
func (h *Handler) Delete(c *gin.Context) {
	id, err := parseDeviceID(c)
	if err != nil {
		response.BadRequest(c, "Invalid device ID")
		return
	}

	if err := h.svc.Delete(id); err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Device")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Device removed successfully")
}

// StartQR godoc
// @Summary     Generate QR Code
// @Description Start the WhatsApp QR login process for a device. QR code is stored in Redis for polling. Admin only.
// @Tags        devices
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "Device ID"
// @Success     200 {object} map[string]interface{}
// @Failure     404 {object} response.errorResponse
// @Failure     409 {object} response.errorResponse
// @Router      /devices/{id}/qr [post]
func (h *Handler) StartQR(c *gin.Context) {
	id, err := parseDeviceID(c)
	if err != nil {
		response.BadRequest(c, "Invalid device ID")
		return
	}

	// IMPORTANT: Use context.Background() — NOT c.Request.Context().
	// The HTTP request completes immediately after this call returns, so using
	// the request context would cancel the whatsmeow QR pairing goroutine the
	// moment the response is sent, causing WhatsApp to record a failed linking
	// attempt and eventually rate-limit the account.
	if err := h.svc.StartQR(context.Background(), id); err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			response.NotFound(c, "Device")
		case errors.Is(err, ErrAlreadyConnected):
			response.Conflict(c, "Device is already connected to WhatsApp")
		default:
			response.InternalError(c)
		}
		return
	}

	response.SuccessWithMessage(c, nil, "QR generation started. Poll /devices/:id/qr-status for the QR code.")
}

// GetQRStatus godoc
// @Summary     Get QR Status
// @Description Poll the current QR code for a device. Returns qr_code string while pending. Admin only.
// @Tags        devices
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "Device ID"
// @Success     200 {object} QRStatusResult
// @Failure     404 {object} response.errorResponse
// @Router      /devices/{id}/qr-status [get]
func (h *Handler) GetQRStatus(c *gin.Context) {
	id, err := parseDeviceID(c)
	if err != nil {
		response.BadRequest(c, "Invalid device ID")
		return
	}

	status, err := h.svc.GetQRStatus(id)
	if err != nil {
		response.InternalError(c)
		return
	}

	response.Success(c, status)
}

// Logout godoc
// @Summary     Logout Device
// @Description Disconnect the WhatsApp session for a device. Admin only.
// @Tags        devices
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "Device ID"
// @Success     200 {object} map[string]interface{}
// @Failure     404 {object} response.errorResponse
// @Router      /devices/{id}/logout [post]
func (h *Handler) Logout(c *gin.Context) {
	id, err := parseDeviceID(c)
	if err != nil {
		response.BadRequest(c, "Invalid device ID")
		return
	}

	if err := h.svc.Logout(id); err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Device")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Device logged out successfully")
}

// Restart godoc
// @Summary     Restart Device Session
// @Description Restart the WhatsApp client session for a device. Admin only.
// @Tags        devices
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "Device ID"
// @Success     200 {object} map[string]interface{}
// @Failure     404 {object} response.errorResponse
// @Router      /devices/{id}/restart [post]
func (h *Handler) Restart(c *gin.Context) {
	id, err := parseDeviceID(c)
	if err != nil {
		response.BadRequest(c, "Invalid device ID")
		return
	}

	if err := h.svc.Restart(id); err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Device")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Device session restarting...")
}

// RegisterRoutes registers all device management routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc, adminOnly gin.HandlerFunc, adminOrCS gin.HandlerFunc) {
	devices := rg.Group("/devices", authMW)
	{
		devices.GET("", h.List)
		devices.POST("", adminOnly, h.Create)
		devices.GET("/:id", h.GetByID)
		devices.DELETE("/:id", adminOnly, h.Delete)
		devices.POST("/:id/qr", adminOnly, h.StartQR)
		devices.GET("/:id/qr-status", adminOnly, h.GetQRStatus)
		devices.POST("/:id/logout", adminOnly, h.Logout)
		devices.POST("/:id/restart", adminOnly, h.Restart)
	}
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

func parseDeviceID(c *gin.Context) (uint, error) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		return 0, err
	}
	return uint(id), nil
}

// ensure context import used
var _ = context.Background
