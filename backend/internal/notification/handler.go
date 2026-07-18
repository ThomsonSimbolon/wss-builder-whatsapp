package notification

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/response"
)

// Handler holds dependencies for notification HTTP handlers.
type Handler struct {
	svc *Service
}

// NewHandler creates a new notification handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// List godoc
// @Summary     List Notifications
// @Description List notifications for the authenticated user.
// @Tags        notifications
// @Security    BearerAuth
// @Produce     json
// @Param       unread_only query bool false "Only return unread notifications"
// @Param       page        query int  false "Page number"
// @Param       per_page    query int  false "Items per page"
// @Success     200 {array} Notification
// @Router      /notifications [get]
func (h *Handler) List(c *gin.Context) {
	userID := middleware.GetUserID(c)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "20"))
	onlyUnread := c.Query("unread_only") == "true"

	notifs, total, err := h.svc.ListForUser(userID, onlyUnread, page, perPage)
	if err != nil {
		response.InternalError(c)
		return
	}

	response.SuccessList(c, notifs, response.Meta{Page: page, PerPage: perPage, Total: total})
}

// MarkRead godoc
// @Summary     Mark Notification as Read
// @Description Mark a specific notification as read.
// @Tags        notifications
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "Notification ID"
// @Success     200 {object} map[string]interface{}
// @Failure     404 {object} response.errorResponse
// @Router      /notifications/{id}/read [put]
func (h *Handler) MarkRead(c *gin.Context) {
	userID := middleware.GetUserID(c)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.BadRequest(c, "Invalid notification ID")
		return
	}

	if err := h.svc.MarkRead(uint(id), userID); err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Notification")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Notification marked as read")
}

// MarkAllRead godoc
// @Summary     Mark All Notifications as Read
// @Description Mark all notifications for the authenticated user as read.
// @Tags        notifications
// @Security    BearerAuth
// @Produce     json
// @Success     200 {object} map[string]interface{}
// @Router      /notifications/read-all [put]
func (h *Handler) MarkAllRead(c *gin.Context) {
	userID := middleware.GetUserID(c)

	if err := h.svc.MarkAllRead(userID); err != nil {
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "All notifications marked as read")
}

// RegisterRoutes registers all notification routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc) {
	notifs := rg.Group("/notifications", authMW)
	{
		notifs.GET("", h.List)
		notifs.PUT("/read-all", h.MarkAllRead) // must be before /:id to avoid conflict
		notifs.PUT("/:id/read", h.MarkRead)
	}
}
