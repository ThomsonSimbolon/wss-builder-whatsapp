package template

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
)

// ─── Response DTO ──────────────────────────────────────────────────────────

// TemplateResponse is the JSON shape sent to the frontend.
// gorm.Model serialises its primary key as "ID" (uppercase), but the frontend
// templateApi.ts expects lowercase "id". This DTO normalises the shape.
type TemplateResponse struct {
	ID        uint   `json:"id"`
	Name      string `json:"name"`
	Content   string `json:"content"`
	Category  string `json:"category"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
}

func toResponse(t *MessageTemplate) TemplateResponse {
	return TemplateResponse{
		ID:        t.ID,
		Name:      t.Name,
		Content:   t.Content,
		Category:  t.Category,
		CreatedAt: t.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
		UpdatedAt: t.UpdatedAt.Format("2006-01-02T15:04:05Z07:00"),
	}
}

func toResponseList(templates []MessageTemplate) []TemplateResponse {
	out := make([]TemplateResponse, len(templates))
	for i := range templates {
		out[i] = toResponse(&templates[i])
	}
	return out
}

// ensure fmt is not needed — TemplateResponse uses uint directly

// Handler handles HTTP requests for message templates.
type Handler struct {
	svc *Service
}

// NewHandler creates a new template handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

type createRequest struct {
	Name     string `json:"name" binding:"required,min=1,max=255"`
	Content  string `json:"content" binding:"required,min=1,max=2000"`
	Category string `json:"category" binding:"max=100"`
}

type updateRequest struct {
	Name     string `json:"name" binding:"required,min=1,max=255"`
	Content  string `json:"content" binding:"required,min=1,max=2000"`
	Category string `json:"category" binding:"max=100"`
}

// List lists all templates.
func (h *Handler) List(c *gin.Context) {
	templates, err := h.svc.List()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, toResponseList(templates))
}

// GetByID retrieves a template by ID.
func (h *Handler) GetByID(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid template ID")
		return
	}

	t, err := h.svc.GetByID(id)
	if err != nil {
		if errors.Is(err, ErrTemplateNotFound) {
			response.NotFound(c, "MessageTemplate")
			return
		}
		response.InternalError(c)
		return
	}
	response.Success(c, toResponse(t))
}

// Create creates a new template.
func (h *Handler) Create(c *gin.Context) {
	var req createRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	t, err := h.svc.Create(req.Name, req.Content, req.Category)
	if err != nil {
		if errors.Is(err, ErrNameRequired) || errors.Is(err, ErrContentRequired) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}
	response.Created(c, toResponse(t))
}

// Update edits an existing template.
func (h *Handler) Update(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid template ID")
		return
	}

	var req updateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	t, err := h.svc.Update(id, req.Name, req.Content, req.Category)
	if err != nil {
		if errors.Is(err, ErrTemplateNotFound) {
			response.NotFound(c, "MessageTemplate")
			return
		}
		if errors.Is(err, ErrNameRequired) || errors.Is(err, ErrContentRequired) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}
	response.Success(c, toResponse(t))
}

// Delete removes a template.
func (h *Handler) Delete(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid template ID")
		return
	}

	if err := h.svc.Delete(id); err != nil {
		if errors.Is(err, ErrTemplateNotFound) {
			response.NotFound(c, "MessageTemplate")
			return
		}
		response.InternalError(c)
		return
	}
	response.SuccessWithMessage(c, nil, "Template deleted successfully")
}

func parseID(c *gin.Context, paramName string) (uint, error) {
	idStr := c.Param(paramName)
	idVal, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		return 0, err
	}
	return uint(idVal), nil
}
