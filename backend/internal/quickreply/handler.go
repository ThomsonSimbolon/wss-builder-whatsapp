package quickreply

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
)

// Handler handles HTTP requests for quick replies.
type Handler struct {
	svc *Service
}

// NewHandler creates a new quickreply handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

type createRequest struct {
	Shortcut string `json:"shortcut" binding:"required,min=1,max=100"`
	Message  string `json:"message" binding:"required,min=1,max=1000"`
	Category string `json:"category" binding:"max=100"`
}

type updateRequest struct {
	Shortcut string `json:"shortcut" binding:"required,min=1,max=100"`
	Message  string `json:"message" binding:"required,min=1,max=1000"`
	Category string `json:"category" binding:"max=100"`
}

// List lists all quick replies.
func (h *Handler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "10"))
	if page < 1 { page = 1 }
	if perPage < 1 || perPage > 100 { perPage = 10 }

	qrs, total, err := h.svc.ListPaginated(page, perPage)
	if err != nil {
		response.InternalError(c)
		return
	}
	response.SuccessList(c, qrs, response.Meta{Page: page, PerPage: perPage, Total: total})
}

// GetByID retrieves a single quick reply by ID.
func (h *Handler) GetByID(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid quick reply ID")
		return
	}

	qr, err := h.svc.GetByID(id)
	if err != nil {
		if errors.Is(err, ErrQuickReplyNotFound) {
			response.NotFound(c, "QuickReply")
			return
		}
		response.InternalError(c)
		return
	}
	response.Success(c, qr)
}

// Create creates a new quick reply.
func (h *Handler) Create(c *gin.Context) {
	var req createRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	qr, err := h.svc.Create(req.Shortcut, req.Message, req.Category)
	if err != nil {
		if errors.Is(err, ErrShortcutRequired) || errors.Is(err, ErrMessageRequired) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}
	response.Created(c, qr)
}

// Update edits an existing quick reply.
func (h *Handler) Update(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid quick reply ID")
		return
	}

	var req updateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	qr, err := h.svc.Update(id, req.Shortcut, req.Message, req.Category)
	if err != nil {
		if errors.Is(err, ErrQuickReplyNotFound) {
			response.NotFound(c, "QuickReply")
			return
		}
		if errors.Is(err, ErrShortcutRequired) || errors.Is(err, ErrMessageRequired) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}
	response.Success(c, qr)
}

// Delete removes a quick reply.
func (h *Handler) Delete(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid quick reply ID")
		return
	}

	if err := h.svc.Delete(id); err != nil {
		if errors.Is(err, ErrQuickReplyNotFound) {
			response.NotFound(c, "QuickReply")
			return
		}
		response.InternalError(c)
		return
	}
	response.SuccessWithMessage(c, nil, "Quick reply deleted successfully")
}

func parseID(c *gin.Context, paramName string) (uint, error) {
	idStr := c.Param(paramName)
	idVal, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		return 0, err
	}
	return uint(idVal), nil
}
