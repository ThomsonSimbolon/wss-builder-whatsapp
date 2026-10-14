package contact

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/logger"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
	"go.uber.org/zap"
)

// ─── Response DTO ─────────────────────────────────────────────────────────────

// ContactResponse is the JSON shape sent to the frontend.
// It bridges the backend Contact model to what the frontend contactApi.ts expects:
//   - id as string (frontend uses string IDs)
//   - phoneNumber (camelCase, not "phone")
//   - labels, optOut, customFields — Phase 2 features, returned as safe empty defaults
type ContactResponse struct {
	ID            string                 `json:"id"`
	Name          string                 `json:"name"`
	PhoneNumber   string                 `json:"phoneNumber"`
	Email         string                 `json:"email,omitempty"`
	Notes         string                 `json:"notes,omitempty"`
	Source        string                 `json:"source"`
	OptOut        bool                   `json:"optOut"`
	Labels        []labelDTO             `json:"labels"`        // always array, never null
	CustomFields  map[string]interface{} `json:"customFields"` // always object, never null
	IsBlacklisted bool                   `json:"isBlacklisted"`
	IsFavorite    bool                   `json:"isFavorite"`
}

type labelDTO struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color"`
}

// toResponse converts a Contact model to the frontend-compatible ContactResponse.
func toResponse(c *Contact) ContactResponse {
	var labels []labelDTO
	if c.Tags != "" {
		parts := strings.Split(c.Tags, ",")
		for _, tag := range parts {
			tag = strings.TrimSpace(tag)
			if tag != "" {
				labels = append(labels, labelDTO{
					ID:    tag,
					Name:  tag,
					Color: getLabelColor(tag),
				})
			}
		}
	}
	if labels == nil {
		labels = []labelDTO{}
	}

	return ContactResponse{
		ID:            fmt.Sprintf("%d", c.ID),
		Name:          c.Name,
		PhoneNumber:   c.Phone,
		Email:         c.Email,
		Notes:         c.Notes,
		Source:        c.Source,
		OptOut:        false,
		Labels:        labels,
		CustomFields:  map[string]interface{}{},
		IsBlacklisted: c.IsBlacklisted,
		IsFavorite:    c.IsFavorite,
	}
}

func getLabelColor(tag string) string {
	colors := []string{
		"#0284c7", // sky
		"#16a34a", // green
		"#ea580c", // orange
		"#e11d48", // rose
		"#7c3aed", // violet
		"#2563eb", // blue
		"#db2777", // pink
		"#ca8a04", // yellow
	}
	var sum int
	for _, ch := range tag {
		sum += int(ch)
	}
	return colors[sum%len(colors)]
}

// toResponseList converts a slice of Contact to []ContactResponse.
func toResponseList(contacts []Contact) []ContactResponse {
	out := make([]ContactResponse, len(contacts))
	for i := range contacts {
		out[i] = toResponse(&contacts[i])
	}
	return out
}

// Handler holds dependencies for contact HTTP handlers.
type Handler struct {
	svc *Service
}

// NewHandler creates a new contact handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// ─── Request DTOs ─────────────────────────────────────────────────────────────

type createContactRequest struct {
	Name        string `json:"name"        binding:"required,min=1,max=255"`
	Phone       string `json:"phone"`       // legacy field name
	PhoneNumber string `json:"phoneNumber"` // camelCase used by frontend
	Email       string `json:"email"        binding:"omitempty,email"`
	Notes       string `json:"notes"`
	Labels      []string `json:"labels"`  // Phase 2 — accepted but not persisted yet
}

// resolvePhone returns whichever of phone/phoneNumber is set (frontend sends phoneNumber).
func (r createContactRequest) resolvePhone() string {
	if r.PhoneNumber != "" {
		return r.PhoneNumber
	}
	return r.Phone
}

type updateContactRequest struct {
	Name          *string  `json:"name"  binding:"omitempty,min=1,max=255"`
	Phone         *string  `json:"phone"`
	PhoneNumber   *string  `json:"phoneNumber"`
	Email         *string  `json:"email" binding:"omitempty,email"`
	Notes         *string  `json:"notes"`
	Labels        []string `json:"labels"`
	IsBlacklisted *bool    `json:"isBlacklisted"`
	IsFavorite    *bool    `json:"isFavorite"`
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

func (h *Handler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "20"))
	if page < 1 { page = 1 }
	if perPage < 1 || perPage > 100 { perPage = 20 }

	contacts, total, err := h.svc.List(ListParams{
		Page:    page,
		PerPage: perPage,
		Search:  c.Query("search"),
	})
	if err != nil {
		response.InternalError(c)
		return
	}
	response.SuccessList(c, toResponseList(contacts), response.Meta{Page: page, PerPage: perPage, Total: total})
}

func (h *Handler) GetByID(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid contact ID")
		return
	}

	contact, err := h.svc.GetByID(id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Contact")
			return
		}
		response.InternalError(c)
		return
	}
	resDto := toResponse(contact)
	response.Success(c, resDto)
}

func (h *Handler) Create(c *gin.Context) {
	var req createContactRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	phone := req.resolvePhone()
	if phone == "" {
		response.ValidationError(c, map[string]string{"phoneNumber": "phone number is required"})
		return
	}

	creatorID := middleware.GetUserID(c)
	var creatorPtr *uint
	if creatorID > 0 {
		creatorPtr = &creatorID
	}

	var tagsStr string
	if len(req.Labels) > 0 {
		tagsStr = strings.Join(req.Labels, ",")
	}

	contact, err := h.svc.Create(CreateContactInput{
		Name:          req.Name,
		Phone:         phone,
		Email:         req.Email,
		Notes:         req.Notes,
		CreatedByID:   creatorPtr,
		Tags:          tagsStr,
		IsBlacklisted: false,
		IsFavorite:    false,
	})
	if err != nil {
		if errors.Is(err, ErrPhoneTaken) {
			response.Conflict(c, "Phone number is already registered")
			return
		}
		response.InternalError(c)
		return
	}
	resDto := toResponse(contact)
	response.Created(c, resDto)
}

func (h *Handler) Update(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid contact ID")
		return
	}

	var req updateContactRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	var phonePtr *string
	if req.PhoneNumber != nil {
		phonePtr = req.PhoneNumber
	} else if req.Phone != nil {
		phonePtr = req.Phone
	}

	var tagsPtr *string
	if req.Labels != nil {
		t := strings.Join(req.Labels, ",")
		tagsPtr = &t
	}

	contact, err := h.svc.Update(id, UpdateContactInput{
		Name:          req.Name,
		Phone:         phonePtr,
		Email:         req.Email,
		Notes:         req.Notes,
		Tags:          tagsPtr,
		IsBlacklisted: req.IsBlacklisted,
		IsFavorite:    req.IsFavorite,
	})
	if err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			response.NotFound(c, "Contact")
		case errors.Is(err, ErrPhoneTaken):
			response.Conflict(c, "Phone number is already registered")
		default:
			response.InternalError(c)
		}
		return
	}
	resDto := toResponse(contact)
	response.Success(c, resDto)
}

func (h *Handler) Delete(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid contact ID")
		return
	}

	if err := h.svc.Delete(id); err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "Contact")
			return
		}
		response.InternalError(c)
		return
	}
	response.SuccessWithMessage(c, nil, "Contact deleted successfully")
}

// Import handles both CSV and Excel file uploads.
// Detects format from the uploaded file's Content-Type or extension.
func (h *Handler) Import(c *gin.Context) {
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		response.BadRequest(c, "File is required (field name: file)")
		return
	}
	defer file.Close()

	ct := header.Header.Get("Content-Type")
	filename := header.Filename

	var result *ImportResult

	creatorID := middleware.GetUserID(c)

	switch {
	case ct == "text/csv" || hasExtension(filename, ".csv"):
		result, err = h.svc.ImportCSV(file, creatorID)
	case ct == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" || hasExtension(filename, ".xlsx"):
		result, err = h.svc.ImportExcel(file, creatorID)
	default:
		response.BadRequest(c, "Unsupported file format. Use .csv or .xlsx")
		return
	}

	if err != nil {
		response.Error(c, http.StatusUnprocessableEntity, "IMPORT_ERROR", err.Error())
		return
	}

	response.Success(c, result)
}

// Export streams all contacts as a CSV file download.
func (h *Handler) Export(c *gin.Context) {
	data, err := h.svc.ExportCSV()
	if err != nil {
		response.InternalError(c)
		return
	}

	c.Header("Content-Disposition", "attachment; filename=contacts.csv")
	c.Header("Content-Type", "text/csv")
	c.Data(http.StatusOK, "text/csv", data)
}

// RegisterRoutes registers all contact management routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc, adminOnly gin.HandlerFunc, adminOrCS gin.HandlerFunc) {
	// All authenticated roles (admin, cs, marketing, hrd) can view contacts
	contacts := rg.Group("/contacts", authMW)
	{
		contacts.GET("", h.List)
		contacts.GET("/:id", h.GetByID)
		contacts.GET("/export", h.Export)

		// Create, edit, and import are restricted to admin, marketing, and hrd
		writeMW := middleware.RequireRole(middleware.RoleAdmin, middleware.RoleMarketing, middleware.RoleHRD)
		contacts.POST("", writeMW, h.Create)
		contacts.PUT("/:id", writeMW, h.Update)
		contacts.POST("/import", writeMW, h.Import)

		// Send message (manual) - restricted to Marketing role only
		marketingOnly := middleware.RequireRole(middleware.RoleMarketing)
		contacts.POST("/:id/send", marketingOnly, h.SendManualMessage)

		// Get recipients for campaign targeting (Admin & Marketing)
		campTargetMW := middleware.RequireRole(middleware.RoleAdmin, middleware.RoleMarketing)
		contacts.POST("/recipients", campTargetMW, h.GetRecipients)
		contacts.GET("/recipients", campTargetMW, h.GetRecipients)

		// Deleting contacts is restricted to admin only
		contacts.DELETE("/:id", adminOnly, h.Delete)
	}
}

// GetRecipients returns a formatted list of recipient objects {phone, name} matching filters or IDs.
func (h *Handler) GetRecipients(c *gin.Context) {
	var req struct {
		Tag          string `json:"tag"`
		FavoriteOnly bool   `json:"favoriteOnly"`
		IDs          []uint `json:"ids"`
	}
	_ = c.ShouldBindJSON(&req)

	if req.Tag == "" {
		req.Tag = c.Query("tag")
	}
	if !req.FavoriteOnly && c.Query("favoriteOnly") == "true" {
		req.FavoriteOnly = true
	}

	contacts, err := h.svc.GetRecipients(req.Tag, req.FavoriteOnly, req.IDs)
	if err != nil {
		response.InternalError(c)
		return
	}

	type RecipientItem struct {
		Phone string `json:"phone"`
		Name  string `json:"name"`
	}

	res := make([]RecipientItem, len(contacts))
	for i, ct := range contacts {
		res[i] = RecipientItem{
			Phone: ct.Phone,
			Name:  ct.Name,
		}
	}

	response.Success(c, res)
}

// SendManualMessage parses input and triggers a manual template message to the contact.
func (h *Handler) SendManualMessage(c *gin.Context) {
	contactID, err := parseID(c)
	if err != nil {
		response.ValidationError(c, map[string]string{"id": "Invalid contact ID"})
		return
	}

	var req struct {
		DeviceID   uint `json:"deviceId" binding:"required"`
		TemplateID uint `json:"templateId" binding:"required"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	userID := middleware.GetUserID(c)
	if err := h.svc.SendManualTemplateMessage(c.Request.Context(), userID, contactID, req.DeviceID, req.TemplateID); err != nil {
		logger.Error("contact.handler: send manual message failed", zap.Error(err))
		response.InternalError(c)
		return
	}

	response.Success(c, gin.H{"message": "Pesan berhasil dikirim"})
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

func parseID(c *gin.Context) (uint, error) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		return 0, err
	}
	return uint(id), nil
}

func hasExtension(filename, ext string) bool {
	if len(filename) < len(ext) {
		return false
	}
	return filename[len(filename)-len(ext):] == ext
}
