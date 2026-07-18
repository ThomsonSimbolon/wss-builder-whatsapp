package customer

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
)

// Handler holds dependencies for customer HTTP handlers.
type Handler struct {
	svc *Service
}

// NewHandler creates a new customer handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

type createCustomerRequest struct {
	ContactID    uint   `json:"contact_id"     binding:"required"`
	AssignedCSID *uint  `json:"assigned_cs_id"`
	Notes        string `json:"notes"`
}

type updateCustomerRequest struct {
	AssignedCSID *uint   `json:"assigned_cs_id"`
	Notes        *string `json:"notes"`
}

func (h *Handler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "20"))
	if page < 1 { page = 1 }
	if perPage < 1 || perPage > 100 { perPage = 20 }

	params := ListParams{Page: page, PerPage: perPage}

	// CS users can only see their own customers
	if middleware.GetUserRole(c) == middleware.RoleCS {
		id := middleware.GetUserID(c)
		params.AssignedCSID = &id
	}

	customers, total, err := h.svc.List(params)
	if err != nil {
		response.InternalError(c)
		return
	}
	response.SuccessList(c, customers, response.Meta{Page: page, PerPage: perPage, Total: total})
}

func (h *Handler) GetByID(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid customer ID")
		return
	}

	cust, err := h.svc.GetByID(id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Customer")
			return
		}
		response.InternalError(c)
		return
	}
	response.Success(c, cust)
}

func (h *Handler) Create(c *gin.Context) {
	var req createCustomerRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	cust, err := h.svc.Create(CreateCustomerInput{
		ContactID:    req.ContactID,
		AssignedCSID: req.AssignedCSID,
		Notes:        req.Notes,
	})
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Created(c, cust)
}

func (h *Handler) Update(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid customer ID")
		return
	}

	var req updateCustomerRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	cust, err := h.svc.Update(id, UpdateCustomerInput{
		AssignedCSID: req.AssignedCSID,
		Notes:        req.Notes,
	})
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Customer")
			return
		}
		response.InternalError(c)
		return
	}
	response.Success(c, cust)
}

func (h *Handler) GetTimeline(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid customer ID")
		return
	}

	timeline, err := h.svc.GetTimeline(id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Customer")
			return
		}
		response.InternalError(c)
		return
	}
	response.Success(c, timeline)
}

// History returns the conversation history for a customer.
// This calls the inbox repository — handled in the inbox module.
// The actual handler is in inbox, referenced here as a route alias.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc) {
	customers := rg.Group("/customers", authMW)
	{
		writeMW := middleware.RequireRole(middleware.RoleAdmin, middleware.RoleCS, middleware.RoleHRD)
		customers.GET("", h.List)
		customers.POST("", writeMW, h.Create)
		customers.GET("/:id", h.GetByID)
		customers.GET("/:id/timeline", h.GetTimeline)
		customers.PUT("/:id", writeMW, h.Update)
		// GET /:id/history is registered by the inbox handler to avoid circular deps
	}
}

func parseID(c *gin.Context) (uint, error) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		return 0, err
	}
	return uint(id), nil
}
