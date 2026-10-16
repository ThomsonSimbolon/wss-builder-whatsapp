package campaign

import (
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"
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

// Anti-ban configuration constants
const (
	MinDelaySeconds         = 10  // Minimum delay between messages (anti-ban)
	MaxDelaySeconds         = 60  // Maximum delay between messages
	MaxRecipientsPerCampaign = 200 // Maximum recipients per campaign (anti-ban)
)

// === ANTI-BAN: Geographic Filtering (Fase 3) ===
// Countries that are more strictly monitored by WhatsApp
// These countries require extra caution when sending bulk messages
var restrictedCountries = map[string]string{
	"1":  "US/Canada",    // USA/Canada - very strict
	"44": "UK",           // United Kingdom
	"49": "Germany",      // Germany
	"33": "France",       // France
	"34": "Spain",        // Spain
	"39": "Italy",        // Italy
	"82": "South Korea",  // South Korea
	"81": "Japan",        // Japan
}

// High risk countries - messages may be flagged more easily
var highRiskCountries = map[string]string{
	"91":  "India",
	"234": "Nigeria",
	"254": "Kenya",
	"233": "Ghana",
	"225": "Ivory Coast",
	"223": "Mali",
	"216": "Tunisia",
	"20":  "Egypt",
}

// phoneRegex matches E.164 phone numbers
var phoneRegex = regexp.MustCompile(`^\+?(\d{1,4})?(\d{6,14})$`)

// extractCountryCode extracts the country code from a phone number
func extractCountryCode(phone string) string {
	// Remove all non-digit characters except leading +
	cleaned := ""
	hasPlus := false
	for _, c := range phone {
		if c == '+' {
			hasPlus = true
			continue
		}
		if c >= '0' && c <= '9' {
			cleaned += string(c)
		}
	}

	if !hasPlus || len(cleaned) < 2 {
		return ""
	}

	// Common country codes are 1-3 digits
	// Try to match country codes in order of length (longest first)
	for i := 3; i >= 1; i-- {
		if len(cleaned) >= i {
			code := cleaned[:i]
			if _, ok := restrictedCountries[code]; ok {
				return code
			}
			if _, ok := highRiskCountries[code]; ok {
				return code
			}
		}
	}

	return ""
}

// validateRecipientCountry validates a recipient's country for anti-ban filtering
func validateRecipientCountry(phone string) (bool, string) {
	code := extractCountryCode(phone)
	if code == "" {
		return true, "" // Can't determine country, allow
	}

	if country, ok := restrictedCountries[code]; ok {
		return false, fmt.Sprintf("Country %s (%s) requires extra verification for bulk messaging", country, "+"+code)
	}

	if country, ok := highRiskCountries[code]; ok {
		return false, fmt.Sprintf("Country %s (%s) has high spam flagging rate. Consider using a dedicated number.", country, "+"+code)
	}

	return true, ""
}

// === END GEOGRAPHIC FILTERING ===

type recipientInput struct {
	Phone string `json:"phone" binding:"required,min=5,max=30"`
	Name  string `json:"name" binding:"max=255"`
}

type createRequest struct {
	Name          string           `json:"name" binding:"required,min=1,max=255"`
	DeviceID      uint             `json:"deviceId"` // optional if rotateDevices is true
	RotateDevices bool             `json:"rotateDevices"`
	DevicePool    string           `json:"devicePool"` // comma-separated e.g. "1,2,5"
	TemplateID    *uint            `json:"templateId,omitempty"`
	Content       string           `json:"content" binding:"required,min=1"`
	ScheduledAt   *string          `json:"scheduledAt,omitempty"` // ISO8601 string
	DelayMin      int              `json:"delayMin"`
	DelayMax      int              `json:"delayMax"`
	MediaType     string           `json:"mediaType,omitempty"`
	MediaURL      string           `json:"mediaUrl,omitempty"`
	Recipients    []recipientInput `json:"recipients" binding:"required,min=1"`
}

// Response DTOs
type CampaignResponse struct {
	ID              uint                `json:"id"`
	Name            string              `json:"name"`
	DeviceID        uint                `json:"deviceId"`
	RotateDevices   bool                `json:"rotateDevices"`
	DevicePool      string              `json:"devicePool,omitempty"`
	TemplateID      *uint               `json:"templateId,omitempty"`
	Content         string              `json:"content"`
	Status          string              `json:"status"`
	ApprovalStatus  string              `json:"approvalStatus"`
	ApprovedByID    *uint               `json:"approvedById,omitempty"`
	ApprovedAt      *string             `json:"approvedAt,omitempty"`
	RejectionReason string              `json:"rejectionReason,omitempty"`
	ScheduledAt     *string             `json:"scheduledAt,omitempty"`
	Total           int                 `json:"total"`
	Sent            int                 `json:"sent"`
	Failed          int                 `json:"failed"`
	DelayMin        int                 `json:"delayMin"`
	DelayMax        int                 `json:"delayMax"`
	MediaType       string              `json:"mediaType,omitempty"`
	MediaURL        string              `json:"mediaUrl,omitempty"`
	CreatedAt       string              `json:"createdAt"`
	UpdatedAt       string              `json:"updatedAt"`
	Recipients      []RecipientResponse `json:"recipients,omitempty"`
}

type RecipientResponse struct {
	ID         uint    `json:"id"`
	CampaignID uint    `json:"campaignId"`
	DeviceID   *uint   `json:"deviceId,omitempty"`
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

	var approvedAt *string
	if c.ApprovedAt != nil {
		aStr := c.ApprovedAt.Format(time.RFC3339)
		approvedAt = &aStr
	}

	res := CampaignResponse{
		ID:              c.ID,
		Name:            c.Name,
		DeviceID:        c.DeviceID,
		RotateDevices:   c.RotateDevices,
		DevicePool:      c.DevicePool,
		TemplateID:      c.TemplateID,
		Content:         c.Content,
		Status:          c.Status,
		ApprovalStatus:  c.ApprovalStatus,
		ApprovedByID:    c.ApprovedByID,
		ApprovedAt:      approvedAt,
		RejectionReason: c.RejectionReason,
		ScheduledAt:     sched,
		Total:           c.Total,
		Sent:            c.Sent,
		Failed:          c.Failed,
		DelayMin:        c.DelayMin,
		DelayMax:        c.DelayMax,
		MediaType:       c.MediaType,
		MediaURL:        c.MediaURL,
		CreatedAt:       c.CreatedAt.Format(time.RFC3339),
		UpdatedAt:       c.UpdatedAt.Format(time.RFC3339),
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
				DeviceID:   r.DeviceID,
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

	// === ANTI-BAN VALIDATION (Fase 1) ===

	// 1. Validate maximum recipients per campaign
	if len(req.Recipients) > MaxRecipientsPerCampaign {
		response.BadRequest(c, fmt.Sprintf(
			"maksimal %d recipient per campaign. Pecah menjadi beberapa campaign untuk mengurangi risiko ban.",
			MaxRecipientsPerCampaign,
		))
		return
	}

	// 2. Validate and normalize delay values (anti-ban: prevent too-fast sending)
	delayMin := req.DelayMin
	if delayMin <= 0 {
		delayMin = MinDelaySeconds // Default minimum
	}
	if delayMin < MinDelaySeconds {
		response.BadRequest(c, fmt.Sprintf(
			"delay minimum adalah %d detik untuk mencegah risiko ban.",
			MinDelaySeconds,
		))
		return
	}

	delayMax := req.DelayMax
	if delayMax <= 0 {
		delayMax = delayMin + 10 // Default: 10 detik lebih dari min
	}
	if delayMax > MaxDelaySeconds {
		response.BadRequest(c, fmt.Sprintf(
			"delay maximum adalah %d detik.",
			MaxDelaySeconds,
		))
		return
	}
	if delayMax < delayMin {
		delayMax = delayMin + 10
	}

	// === ANTI-BAN: Geographic Filtering (Fase 3) ===
	// Check for restricted or high-risk countries
	restrictedRecipients := []string{}
	highRiskRecipients := []string{}

	for _, r := range req.Recipients {
		valid, msg := validateRecipientCountry(r.Phone)
		if !valid {
			if strings.Contains(msg, "requires extra verification") {
				restrictedRecipients = append(restrictedRecipients, r.Phone)
			} else if strings.Contains(msg, "high spam flagging") {
				highRiskRecipients = append(highRiskRecipients, r.Phone)
			}
		}
	}

	// Block if any restricted country recipients found
	if len(restrictedRecipients) > 0 {
		response.BadRequest(c, fmt.Sprintf(
			"Tidak dapat mengirim ke %d nomor dari negara terbatas (US/UK/Germany dll). "+
				"Hapus nomor ini atau gunakan API WhatsApp Business untuk negara ini.",
			len(restrictedRecipients),
		))
		return
	}

	// Warn about high-risk countries (but allow)
	if len(highRiskRecipients) > 0 {
		logger := fmt.Sprintf("Peringatan: %d nomor dari negara dengan tingkat spam tinggi (India/Nigeria dll). "+
			"Nomor dapat di-flag sebagai spam lebih mudah. Pertimbangkan menggunakan nomor khusus.",
			len(highRiskRecipients))
		// Log warning but continue (we'll include in response)
		_ = logger
	}
	// === END GEOGRAPHIC FILTERING ===

	// === END ANTI-BAN VALIDATION ===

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
		Name:          req.Name,
		DeviceID:      req.DeviceID,
		RotateDevices: req.RotateDevices,
		DevicePool:    req.DevicePool,
		TemplateID:    req.TemplateID,
		Content:       req.Content,
		ScheduledAt:   scheduledAt,
		DelayMin:      delayMin, // Use validated delay values
		DelayMax:      delayMax, // Use validated delay values
		MediaType:     req.MediaType,
		MediaURL:      req.MediaURL,
		Recipients:    recList,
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

// SubmitApproval submits campaign for supervisor/admin approval.
func (h *Handler) SubmitApproval(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid campaign id")
		return
	}

	campaign, err := h.svc.SubmitApproval(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Campaign")
			return
		}
		response.BadRequest(c, err.Error())
		return
	}

	response.SuccessWithMessage(c, toCampaignResponse(campaign, nil), "kampanye berhasil diajukan untuk approval")
}

// Approve approves a pending campaign.
func (h *Handler) Approve(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid campaign id")
		return
	}

	userID := c.GetUint("userID")
	campaign, err := h.svc.ApproveCampaign(id, userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Campaign")
			return
		}
		response.BadRequest(c, err.Error())
		return
	}

	response.SuccessWithMessage(c, toCampaignResponse(campaign, nil), "kampanye berhasil disetujui")
}

type rejectRequest struct {
	Reason string `json:"reason" binding:"required,min=3,max=500"`
}

// Reject rejects a pending campaign with a note.
func (h *Handler) Reject(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "invalid campaign id")
		return
	}

	var req rejectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	userID := c.GetUint("userID")
	campaign, err := h.svc.RejectCampaign(id, userID, req.Reason)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Campaign")
			return
		}
		response.BadRequest(c, err.Error())
		return
	}

	response.SuccessWithMessage(c, toCampaignResponse(campaign, nil), "kampanye telah ditolak")
}

// GetRotationStatus returns live rotation and quota status for all connected devices.
func (h *Handler) GetRotationStatus(c *gin.Context) {
	status, err := h.svc.GetRotationStatus()
	if err != nil {
		response.BadRequest(c, err.Error())
		return
	}
	response.Success(c, status)
}

func parseID(c *gin.Context, paramName string) (uint, error) {
	idStr := c.Param(paramName)
	idVal, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		return 0, err
	}
	return uint(idVal), nil
}
