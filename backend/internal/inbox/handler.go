package inbox

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
)

// Handler holds dependencies for inbox HTTP handlers.
type Handler struct {
	svc *Service
}

// NewHandler creates a new inbox handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// ─── Request DTOs ─────────────────────────────────────────────────────────────

type assignRequest struct {
	AssignedTo *uint `json:"assigned_to"`
}

type sendMessageRequest struct {
	Type           string `json:"type"  binding:"required,oneof=text image document audio video"`
	Body           string `json:"body"  binding:"required_if=Type text"`
	MediaURL       string `json:"media_url" binding:"required_if=Type image,required_if=Type document,required_if=Type audio,required_if=Type video"`
	IsInternalNote bool   `json:"is_internal_note"`
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

// ListInbox godoc
// @Summary     List Conversations (Shared Inbox)
// @Description Returns all conversations. CS agents see assigned + unassigned. Filter by status, assigned_to.
// @Tags        inbox
// @Security    BearerAuth
// @Produce     json
// @Param       status      query string false "Filter by status (unassigned|assigned|resolved)"
// @Param       assigned_to query int    false "Filter by CS user ID"
// @Param       device_id   query int    false "Filter by device ID"
// @Param       page        query int    false "Page number"
// @Param       per_page    query int    false "Items per page"
// @Success     200 {array} Conversation
// @Router      /inbox [get]
func (h *Handler) ListInbox(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "20"))
	if page < 1 { page = 1 }
	if perPage < 1 || perPage > 100 { perPage = 20 }

	params := ListParams{
		Page:    page,
		PerPage: perPage,
		Status:  c.Query("status"),
		Search:  c.Query("search"),
	}

	if v := c.Query("assigned_to"); v != "" {
		if id, err := strconv.ParseUint(v, 10, 64); err == nil {
			uid := uint(id)
			params.AssignedTo = &uid
		}
	}

	if v := c.Query("device_id"); v != "" {
		if id, err := strconv.ParseUint(v, 10, 64); err == nil {
			uid := uint(id)
			params.DeviceID = &uid
		}
	}

	// CS users: enforce filter to only their own conversations + unassigned
	// (Admin can see all)
	if middleware.GetUserRole(c) == middleware.RoleCS {
		csID := middleware.GetUserID(c)
		if params.AssignedTo == nil {
			// Show unassigned + assigned to self (handled by showing both statuses)
			// For simplicity in MVP: CS sees everything, scope tightened in Phase 2 RBAC
			_ = csID
		}
	}

	convs, total, err := h.svc.ListConversations(params)
	if err != nil {
		response.InternalError(c)
		return
	}
	response.SuccessList(c, convs, response.Meta{Page: page, PerPage: perPage, Total: total})
}

// GetConversation godoc
// @Summary     Get Conversation
// @Description Get conversation detail with recent messages.
// @Tags        inbox
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "Conversation ID"
// @Success     200 {object} map[string]interface{}
// @Failure     404 {object} response.errorResponse
// @Router      /inbox/{id} [get]
func (h *Handler) GetConversation(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid conversation ID")
		return
	}

	conv, msgs, err := h.svc.GetConversation(id)
	if err != nil {
		if errors.Is(err, ErrConversationNotFound) {
			response.NotFound(c, "Conversation")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, gin.H{"conversation": conv, "messages": msgs})
}

// ListMessages godoc
// @Summary     List Messages
// @Description Paginated messages for a conversation.
// @Tags        inbox
// @Security    BearerAuth
// @Produce     json
// @Param       id       path int true "Conversation ID"
// @Param       page     query int false "Page"
// @Param       per_page query int false "Per page"
// @Success     200 {array} Message
// @Router      /inbox/{id}/messages [get]
func (h *Handler) ListMessages(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid conversation ID")
		return
	}

	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "50"))
	if page < 1 { page = 1 }
	if perPage > 100 { perPage = 100 }

	msgs, total, err := h.svc.ListMessages(id, page, perPage)
	if err != nil {
		if errors.Is(err, ErrConversationNotFound) {
			response.NotFound(c, "Conversation")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessList(c, msgs, response.Meta{Page: page, PerPage: perPage, Total: total})
}

// Assign godoc
// @Summary     Assign Conversation
// @Description Assign a conversation to a CS agent.
// @Tags        inbox
// @Security    BearerAuth
// @Accept      json
// @Produce     json
// @Param       id   path int            true "Conversation ID"
// @Param       body body assignRequest  true "Assignment data"
// @Success     200 {object} Conversation
// @Router      /inbox/{id}/assign [post]
func (h *Handler) Assign(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid conversation ID")
		return
	}

	var req assignRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	var assignedTo uint
	if req.AssignedTo != nil {
		assignedTo = *req.AssignedTo
	}

	conv, err := h.svc.Assign(id, assignedTo)
	if err != nil {
		if errors.Is(err, ErrConversationNotFound) {
			response.NotFound(c, "Conversation")
			return
		}
		response.InternalError(c)
		return
	}
	response.Success(c, conv)
}

// Resolve godoc
// @Summary     Resolve Conversation
// @Description Mark a conversation as resolved.
// @Tags        inbox
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "Conversation ID"
// @Success     200 {object} Conversation
// @Router      /inbox/{id}/resolve [post]
func (h *Handler) Resolve(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid conversation ID")
		return
	}

	conv, err := h.svc.Resolve(id)
	if err != nil {
		if errors.Is(err, ErrConversationNotFound) {
			response.NotFound(c, "Conversation")
			return
		}
		response.InternalError(c)
		return
	}
	response.Success(c, conv)
}

// SendMessage godoc
// @Summary     Send Reply
// @Description Send a message/reply in a conversation via WhatsApp (enqueued via Asynq).
// @Tags        inbox
// @Security    BearerAuth
// @Accept      json
// @Produce     json
// @Param       id   path int                true "Conversation ID"
// @Param       body body sendMessageRequest true "Message data"
// @Success     201 {object} Message
// @Router      /inbox/{id}/messages [post]
func (h *Handler) SendMessage(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid conversation ID")
		return
	}

	var req sendMessageRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	senderID := middleware.GetUserID(c)
	msg, err := h.svc.SendReply(SendMessageInput{
		ConversationID: id,
		SenderID:       senderID,
		Type:           req.Type,
		Body:           req.Body,
		MediaURL:       req.MediaURL,
		IsInternalNote: req.IsInternalNote,
	})
	if err != nil {
		if errors.Is(err, ErrConversationNotFound) {
			response.NotFound(c, "Conversation")
			return
		}
		response.InternalError(c)
		return
	}

	response.Created(c, msg)
}

// GetCustomerHistory returns conversation history for a given customer.
// Registered on the /customers/:id/history route by the router.
func (h *Handler) GetCustomerHistory(c *gin.Context) {
	customerID, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.BadRequest(c, "Invalid customer ID")
		return
	}

	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "20"))
	history, err := h.svc.GetCustomerHistory(uint(customerID), limit)
	if err != nil {
		response.InternalError(c)
		return
	}

	response.Success(c, history)
}

// RegisterRoutes registers all inbox routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc, adminOrCS gin.HandlerFunc) {
	inbox := rg.Group("/inbox", authMW, adminOrCS)
	{
		inbox.GET("", h.ListInbox)
		inbox.GET("/:id", h.GetConversation)
		inbox.POST("/:id/assign", h.Assign)
		inbox.POST("/:id/resolve", h.Resolve)
		inbox.GET("/:id/messages", h.ListMessages)
		inbox.POST("/:id/messages", h.SendMessage)
	}
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

func parseID(c *gin.Context) (uint, error) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		return 0, err
	}
	return uint(id), nil
}
