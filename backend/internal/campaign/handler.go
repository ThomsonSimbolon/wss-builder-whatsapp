package campaign

import (
	"errors"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
	"gorm.io/gorm"
)

// Handler handles Gin HTTP routing for the campaigns domain.
type Handler struct {
	svc *Service
}

// NewHandler creates a new campaign handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// DTOs for client request payloads
type recipientInput struct {
	Phone string `json:"phone" binding:"required,min=5,max=30"`
	Name  string `json:"name" binding:"max=255"`
}

type createRequest struct {
	Name        string           `json:"name" binding:"required,min=1,max=255"`
	DeviceID    uint             `json:"deviceId" binding:"required"`
	TemplateID  *uint            `json:"templateId,omitempty"`
	Content     string           `json:"content" binding:"required,min=1"`
	ScheduledAt *string          `json:"scheduledAt,omitempty"` // ISO8601 string
	DelayMin    int              `json:"delayMin"`
	DelayMax    int              `json:"delayMax"`
	Recipients  []recipientInput `json:"recipients" binding:"required,min=1"`
}

// Response DTOs
type CampaignResponse struct {
	ID          uint                `json:"id"`
	Name        string              `json:"name"`
	DeviceID    uint                `json:"deviceId"`
	TemplateID  *uint               `json:"templateId,omitempty"`
	Content     string              `json:"content"`
	Status      string              `json:"status"`
	ScheduledAt *string             `json:"scheduledAt,omitempty"`
	Total       int                 `json:"total"`
	Sent        int                 `json:"sent"`
	Failed      int                 `json:"failed"`
	DelayMin    int                 `json:"delayMin"`
	DelayMax    int                 `json:"delayMax"`
	CreatedAt   string              `json:"createdAt"`
	UpdatedAt   string              `json:"updatedAt"`
	Recipients  []RecipientResponse `json:"recipients,omitempty"`
}

type RecipientResponse struct {
	ID         uint    `json:"id"`
	CampaignID uint    `json:"campaignId"`
	Phone      string  `json:"phone"`
	Name       string  `json:"name"`
	Status     string  `json:"status"`
	SentAt     *string `json:"sentAt,omitempty"`
	ErrorMsg   string  `json:"errorMsg,omitempty"`
}

func toCampaignResponse(c *Campaign, recipients []CampaignRecipient) CampaignResponse {
	var sched *string
	if c.ScheduledAt != nil {
		sStr := c.ScheduledAt.Format(time.RFC3339)
		sched = &sStr
	}

	res := CampaignResponse{
		ID:          c.ID,
		Name:        c.Name,
		DeviceID:    c.DeviceID,
		TemplateID:  c.TemplateID,
		Content:     c.Content,
		Status:      c.Status,
		ScheduledAt: sched,
		Total:       c.Total,
		Sent:        c.Sent,
		Failed:      c.Failed,
		DelayMin:    c.DelayMin,
		DelayMax:    c.DelayMax,
		CreatedAt:   c.CreatedAt.Format(time.RFC3339),
		UpdatedAt:   c.UpdatedAt.Format(time.RFC3339),
	}

	if len(recipients) > 0 {
		res.Recipients = make([]RecipientResponse, len(recipients))
		for i, r := range recipients {
			var sent *string
			if r.SentAt != nil {
				sTime := r.SentAt.Format(time.RFC3339)
				sent = &sTime
			}
			res.Recipients[i] = RecipientResponse{
				ID:         r.ID,
				CampaignID: r.CampaignID,
				Phone:      r.Phone,
				Name:       r.Name,
				Status:     r.Status,
				SentAt:     sent,
				ErrorMsg:   r.ErrorMsg,
			}
		}
	}

	return res
}

func toCampaignResponseList(campaigns []Campaign) []CampaignResponse {
	out := make([]CampaignResponse, len(campaigns))
	for i := range campaigns {
		out[i] = toCampaignResponse(&campaigns[i], nil)
	}
	return out
}

// Create handles campaign drafts or schedule creation.
func (h *Handler) Create(c *gin.Context) {
	var req createRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	var scheduledAt *time.Time
	if req.ScheduledAt != nil && *req.ScheduledAt != "" {
		t, err := time.Parse(time.RFC3339, *req.ScheduledAt)
		if err != nil {
			response.BadRequest(c, "invalid scheduledAt format (must be RFC3339 ISO string)")
			return
		}
		scheduledAt = &t
	}

	recList := make([]struct {
		Phone string
		Name  string
	}, len(req.Recipients))
	for i, r := range req.Recipients {
		recList[i] = struct {
			Phone string
			Name  string
		}{
			Phone: r.Phone,
			Name:  r.Name,
		}
	}

	campaign, err := h.svc.CreateCampaign(CreateInput{
		Name:        req.Name,
		DeviceID:    req.DeviceID,
		TemplateID:  req.TemplateID,
		Content:     req.Content,
		ScheduledAt: scheduledAt,
		DelayMin:    req.DelayMin,
		DelayMax:    req.DelayMax,
		Recipients:  recList,
	})
	if err != nil {
		response.BadRequest(c, err.Error())
		return
	}

	response.Created(c, toCampaignResponse(campaign, nil))
}

// List returns all campaigns.
func (h *Handler) List(c *gin.Context) {
	campaigns, err := h.svc.ListCampaigns()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, toCampaignResponseList(campaigns))
}

// GetByID returns detailed campaign with recipient stats.
func (h *Handler) GetByID(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid campaign id")
		return
	}

	campaign, recipients, err := h.svc.GetCampaignByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Campaign")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, toCampaignResponse(campaign, recipients))
}

// Start launches a campaign draft immediately.
func (h *Handler) Start(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid campaign id")
		return
	}

	campaign, err := h.svc.StartCampaign(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Campaign")
			return
		}
		response.BadRequest(c, err.Error())
		return
	}

	response.Success(c, toCampaignResponse(campaign, nil))
}

// Pause pauses campaign executions.
func (h *Handler) Pause(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid campaign id")
		return
	}

	campaign, err := h.svc.PauseCampaign(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Campaign")
			return
		}
		response.BadRequest(c, err.Error())
		return
	}

	response.Success(c, toCampaignResponse(campaign, nil))
}

// Resume restarts a paused campaign execution.
func (h *Handler) Resume(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid campaign id")
		return
	}

	campaign, err := h.svc.ResumeCampaign(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Campaign")
			return
		}
		response.BadRequest(c, err.Error())
		return
	}

	response.Success(c, toCampaignResponse(campaign, nil))
}

// Delete deletes campaign drafts.
func (h *Handler) Delete(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid campaign id")
		return
	}

	if err := h.svc.DeleteCampaign(id); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Campaign")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "campaign deleted successfully")
}

func parseID(c *gin.Context, paramName string) (uint, error) {
	idStr := c.Param(paramName)
	idVal, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		return 0, err
	}
	return uint(idVal), nil
}
