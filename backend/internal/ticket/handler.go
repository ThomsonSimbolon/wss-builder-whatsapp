package ticket

import (
	"errors"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/internal/user"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
)

// Handler handles HTTP requests for tickets.
type Handler struct {
	svc      *Service
	userRepo *user.Repository
}

func NewHandler(svc *Service, userRepo *user.Repository) *Handler {
	return &Handler{svc: svc, userRepo: userRepo}
}

// ─── Request DTOs ─────────────────────────────────────────────────────────────

type createRequest struct {
	Title          string `json:"title" binding:"required,min=1,max=255"`
	Description    string `json:"description"`
	Priority       string `json:"priority" binding:"omitempty,oneof=low medium high urgent"`
	Category       string `json:"category" binding:"omitempty,oneof=billing technical complaint general"`
	ConversationID *uint  `json:"conversation_id"`
	CustomerID     *uint  `json:"customer_id"`
	Source         string `json:"source"`
}

type updateRequest struct {
	Title    string `json:"title"`
	Priority string `json:"priority" binding:"omitempty,oneof=low medium high urgent"`
	Status   string `json:"status" binding:"omitempty,oneof=open in_progress resolved closed"`
	Category string `json:"category" binding:"omitempty,oneof=billing technical complaint general"`
	Tags     string `json:"tags"`
}

type assignRequest struct {
	AssignedTo   uint   `json:"assigned_to" binding:"required"`
	AssignedName string `json:"assigned_name"` // optional: name of the agent
}

type createCommentRequest struct {
	Content    string `json:"content" binding:"required,min=1,max=2000"`
	IsInternal bool   `json:"is_internal"`
}

// ─── Response DTOs ────────────────────────────────────────────────────────────

type TicketResponse struct {
	ID              uint       `json:"id"`
	Title          string     `json:"title"`
	Description    string     `json:"description"`
	Priority       string     `json:"priority"`
	Status         string     `json:"status"`
	Category       string     `json:"category"`
	ConversationID *uint      `json:"conversation_id,omitempty"`
	CustomerID     *uint      `json:"customer_id,omitempty"`
	AssignedTo     *uint      `json:"assigned_to,omitempty"`
	AssignedToName string     `json:"assigned_to_name,omitempty"`
	CreatedByID    uint       `json:"created_by_id"`
	CreatedByName  string     `json:"created_by_name,omitempty"`
	DueAt          *time.Time `json:"due_at,omitempty"`
	FirstResponseAt *time.Time `json:"first_response_at,omitempty"`
	ResolvedAt     *time.Time `json:"resolved_at,omitempty"`
	SLAStatus      string     `json:"sla_status"`
	SLABreachedAt  *time.Time `json:"sla_breached_at,omitempty"`
	Tags           string     `json:"tags,omitempty"`
	Source         string     `json:"source"`
	CreatedAt      string     `json:"created_at"`
	UpdatedAt      string     `json:"updated_at"`
}

type CommentResponse struct {
	ID         uint   `json:"id"`
	TicketID   uint   `json:"ticket_id"`
	AuthorID   uint   `json:"author_id"`
	AuthorName string `json:"author_name"`
	Content    string `json:"content"`
	IsInternal bool   `json:"is_internal"`
	CreatedAt  string `json:"created_at"`
}

func toTicketResponse(t *Ticket) TicketResponse {
	return TicketResponse{
		ID:              t.ID,
		Title:          t.Title,
		Description:    t.Description,
		Priority:       t.Priority,
		Status:         t.Status,
		Category:       t.Category,
		ConversationID: t.ConversationID,
		CustomerID:     t.CustomerID,
		AssignedTo:     t.AssignedTo,
		AssignedToName: t.AssignedToName,
		CreatedByID:    t.CreatedByID,
		CreatedByName:  t.CreatedByName,
		DueAt:          t.DueAt,
		FirstResponseAt: t.FirstResponseAt,
		ResolvedAt:     t.ResolvedAt,
		SLAStatus:      t.SLAStatus,
		SLABreachedAt:  t.SLABreachedAt,
		Tags:           t.Tags,
		Source:         t.Source,
		CreatedAt:      t.CreatedAt.Format(time.RFC3339),
		UpdatedAt:      t.UpdatedAt.Format(time.RFC3339),
	}
}

func toTicketListResponse(tickets []Ticket) []TicketResponse {
	out := make([]TicketResponse, len(tickets))
	for i := range tickets {
		out[i] = toTicketResponse(&tickets[i])
	}
	return out
}

func toCommentResponse(c *TicketComment) CommentResponse {
	return CommentResponse{
		ID:         c.ID,
		TicketID:   c.TicketID,
		AuthorID:   c.AuthorID,
		AuthorName: c.AuthorName,
		Content:    c.Content,
		IsInternal: c.IsInternal,
		CreatedAt:  c.CreatedAt.Format(time.RFC3339),
	}
}

func toCommentListResponse(comments []TicketComment) []CommentResponse {
	out := make([]CommentResponse, len(comments))
	for i := range comments {
		out[i] = toCommentResponse(&comments[i])
	}
	return out
}

// ─── HTTP Handlers ───────────────────────────────────────────────────────────

// List handles GET /tickets with filtering and pagination.
func (h *Handler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "20"))
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 100 {
		perPage = 20
	}

	filter := ListFilter{
		Page:     page,
		PerPage:  perPage,
		Status:   c.Query("status"),
		Priority: c.Query("priority"),
		Category: c.Query("category"),
		Search:   c.Query("search"),
	}

	if assignedStr := c.Query("assigned_to"); assignedStr != "" {
		if id, err := strconv.ParseUint(assignedStr, 10, 32); err == nil {
			aid := uint(id)
			filter.AssignedTo = &aid
		}
	}

	tickets, total, err := h.svc.List(filter)
	if err != nil {
		response.InternalError(c)
		return
	}
	response.SuccessList(c, toTicketListResponse(tickets), response.Meta{Page: page, PerPage: perPage, Total: total})
}

// GetByID handles GET /tickets/:id.
func (h *Handler) GetByID(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid ticket id")
		return
	}

	t, err := h.svc.GetByID(id)
	if err != nil {
		if errors.Is(err, ErrTicketNotFound) {
			response.NotFound(c, "Ticket")
			return
		}
		response.InternalError(c)
		return
	}

	// Get comments - admin/cs can see internal notes
	comments, _ := h.svc.ListComments(id, true)

	response.Success(c, gin.H{
		"ticket":   toTicketResponse(t),
		"comments": toCommentListResponse(comments),
	})
}

// Create handles POST /tickets.
func (h *Handler) Create(c *gin.Context) {
	var req createRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	userID := middleware.GetUserID(c)
	userName := h.getUserName(userID)

	ticket, err := h.svc.Create(
		req.Title,
		req.Description,
		req.Priority,
		req.Category,
		req.Source,
		userID,
		userName,
		req.ConversationID,
		req.CustomerID,
	)
	if err != nil {
		if errors.Is(err, ErrTitleRequired) || errors.Is(err, ErrPriorityInvalid) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}

	response.Created(c, toTicketResponse(ticket))
}

// Update handles PUT /tickets/:id.
func (h *Handler) Update(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid ticket id")
		return
	}

	var req updateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	ticket, err := h.svc.Update(id, req.Priority, req.Status, req.Category, req.Tags)
	if err != nil {
		if errors.Is(err, ErrTicketNotFound) {
			response.NotFound(c, "Ticket")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, toTicketResponse(ticket))
}

// Assign handles POST /tickets/:id/assign.
func (h *Handler) Assign(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid ticket id")
		return
	}

	var req assignRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	// Resolve agent name: use provided name or lookup from user repository
	agentName := req.AssignedName
	if agentName == "" {
		agentName = h.getUserName(req.AssignedTo)
	}

	ticket, err := h.svc.Assign(id, req.AssignedTo, agentName)
	if err != nil {
		if errors.Is(err, ErrTicketNotFound) {
			response.NotFound(c, "Ticket")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, toTicketResponse(ticket))
}

// Resolve handles POST /tickets/:id/resolve.
func (h *Handler) Resolve(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid ticket id")
		return
	}

	ticket, err := h.svc.Resolve(id)
	if err != nil {
		if errors.Is(err, ErrTicketNotFound) {
			response.NotFound(c, "Ticket")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, toTicketResponse(ticket))
}

// Close handles POST /tickets/:id/close.
func (h *Handler) Close(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid ticket id")
		return
	}

	ticket, err := h.svc.Close(id)
	if err != nil {
		if errors.Is(err, ErrTicketNotFound) {
			response.NotFound(c, "Ticket")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, toTicketResponse(ticket))
}

// Delete handles DELETE /tickets/:id.
func (h *Handler) Delete(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid ticket id")
		return
	}

	if err := h.svc.Delete(id); err != nil {
		if errors.Is(err, ErrTicketNotFound) {
			response.NotFound(c, "Ticket")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Ticket deleted successfully")
}

// CreateComment handles POST /tickets/:id/comments.
func (h *Handler) CreateComment(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid ticket id")
		return
	}

	var req createCommentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	userID := middleware.GetUserID(c)
	userName := h.getUserName(userID)

	comment, err := h.svc.CreateComment(id, userID, userName, req.Content, req.IsInternal)
	if err != nil {
		response.InternalError(c)
		return
	}

	// If this is first response from CS agent, record SLA
	if !req.IsInternal {
		_ = h.svc.RecordFirstResponse(id)
	}

	response.Created(c, toCommentResponse(comment))
}

// DeleteComment handles DELETE /tickets/:ticket_id/comments/:comment_id.
func (h *Handler) DeleteComment(c *gin.Context) {
	commentID, err := parseID(c, "comment_id")
	if err != nil {
		response.BadRequest(c, "invalid comment id")
		return
	}

	if err := h.svc.DeleteComment(commentID); err != nil {
		if errors.Is(err, ErrCommentNotFound) {
			response.NotFound(c, "Comment")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Comment deleted successfully")
}

// GetStats handles GET /tickets/stats.
func (h *Handler) GetStats(c *gin.Context) {
	stats, err := h.svc.GetStats()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, stats)
}

// parseID extracts uint ID from URL params.
func parseID(c *gin.Context, param string) (uint, error) {
	id, err := strconv.ParseUint(c.Param(param), 10, 32)
	if err != nil {
		return 0, err
	}
	return uint(id), nil
}

// getUserName retrieves user name by ID from the user repository.
func (h *Handler) getUserName(userID uint) string {
	if h.userRepo == nil {
		return ""
	}
	u, err := h.userRepo.FindByID(userID)
	if err != nil {
		return ""
	}
	return u.Name
}
