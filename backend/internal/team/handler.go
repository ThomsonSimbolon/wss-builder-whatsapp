package team

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
	"gorm.io/gorm"
)

// Handler handles HTTP requests for teams.
type Handler struct {
	svc *Service
}

// NewHandler creates a new team handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

type createTeamRequest struct {
	Name        string `json:"name" binding:"required,min=2,max=100"`
	Description string `json:"description" binding:"max=1000"`
}

type updateTeamRequest struct {
	Name        string `json:"name" binding:"required,min=2,max=100"`
	Description string `json:"description" binding:"max=1000"`
}

type addMemberRequest struct {
	UserID uint `json:"user_id" binding:"required"`
}

// DTO Response formats for frontend compatibility (lowercase id)
type UserResponse struct {
	ID       uint   `json:"id"`
	Name     string `json:"name"`
	Email    string `json:"email"`
	Role     string `json:"role"`
	IsActive bool   `json:"is_active"`
}

type TeamResponse struct {
	ID          uint           `json:"id"`
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Members     []UserResponse `json:"members,omitempty"`
	CreatedAt   string         `json:"createdAt"`
	UpdatedAt   string         `json:"updatedAt"`
}

func toTeamResponse(t *Team) TeamResponse {
	var members []UserResponse
	if len(t.Members) > 0 {
		members = make([]UserResponse, len(t.Members))
		for i, m := range t.Members {
			members[i] = UserResponse{
				ID:       m.ID,
				Name:     m.Name,
				Email:    m.Email,
				Role:     m.Role,
				IsActive: m.IsActive,
			}
		}
	}

	return TeamResponse{
		ID:          t.ID,
		Name:        t.Name,
		Description: t.Description,
		Members:     members,
		CreatedAt:   t.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
		UpdatedAt:   t.UpdatedAt.Format("2006-01-02T15:04:05Z07:00"),
	}
}

func toTeamResponseList(teams []Team) []TeamResponse {
	res := make([]TeamResponse, len(teams))
	for i := range teams {
		res[i] = toTeamResponse(&teams[i])
	}
	return res
}

// List handles listing all teams.
func (h *Handler) List(c *gin.Context) {
	teams, err := h.svc.List()
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, toTeamResponseList(teams))
}

// GetByID handles retrieving a single team by ID.
func (h *Handler) GetByID(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid team ID")
		return
	}

	t, err := h.svc.GetByID(id)
	if err != nil {
		if errors.Is(err, ErrTeamNotFound) {
			response.NotFound(c, "Team")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, toTeamResponse(t))
}

// Create handles creating a new team.
func (h *Handler) Create(c *gin.Context) {
	var req createTeamRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	t, err := h.svc.Create(req.Name, req.Description)
	if err != nil {
		if errors.Is(err, ErrTeamNameRequired) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}

	response.Created(c, toTeamResponse(t))
}

// Update handles editing a team's metadata.
func (h *Handler) Update(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid team ID")
		return
	}

	var req updateTeamRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	t, err := h.svc.Update(id, req.Name, req.Description)
	if err != nil {
		if errors.Is(err, ErrTeamNotFound) {
			response.NotFound(c, "Team")
			return
		}
		if errors.Is(err, ErrTeamNameRequired) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, toTeamResponse(t))
}

// Delete handles deleting a team.
func (h *Handler) Delete(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid team ID")
		return
	}

	if err := h.svc.Delete(id); err != nil {
		if errors.Is(err, ErrTeamNotFound) {
			response.NotFound(c, "Team")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Team deleted successfully")
}

// AddMember handles assigning a user to a team.
func (h *Handler) AddMember(c *gin.Context) {
	teamID, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid team ID")
		return
	}

	var req addMemberRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	if err := h.svc.AddMember(teamID, req.UserID); err != nil {
		if errors.Is(err, ErrTeamNotFound) {
			response.NotFound(c, "Team")
			return
		}
		if errors.Is(err, ErrUserNotFound) {
			response.NotFound(c, "User")
			return
		}
		if errors.Is(err, ErrUserInactive) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Member added to team successfully")
}

// RemoveMember handles removing a user from their current team.
func (h *Handler) RemoveMember(c *gin.Context) {
	userID, err := parseID(c, "userId")
	if err != nil {
		response.BadRequest(c, "Invalid user ID")
		return
	}

	if err := h.svc.RemoveMember(userID); err != nil {
		if errors.Is(err, ErrUserNotFound) {
			response.NotFound(c, "User")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Member removed from team successfully")
}

// parseID extracts a uint ID from URL path params.
func parseID(c *gin.Context, paramName string) (uint, error) {
	idStr := c.Param(paramName)
	idVal, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		return 0, err
	}
	return uint(idVal), nil
}

type createNoteRequest struct {
	TargetType   string `json:"target_type" binding:"required,oneof=team user"`
	TargetTeamID *uint  `json:"target_team_id"`
	TargetUserID *uint  `json:"target_user_id"`
	Content      string `json:"content" binding:"required"`
}

type NoteResponse struct {
	ID           uint   `json:"id"`
	HRDUserID    uint   `json:"hrd_user_id"`
	TargetType   string `json:"target_type"`
	TargetTeamID *uint  `json:"target_team_id,omitempty"`
	TargetUserID *uint  `json:"target_user_id,omitempty"`
	Content      string `json:"content"`
	CreatedAt    string `json:"createdAt"`
}

func toNoteResponse(n *HRDNote) NoteResponse {
	return NoteResponse{
		ID:           n.ID,
		HRDUserID:    n.HRDUserID,
		TargetType:   n.TargetType,
		TargetTeamID: n.TargetTeamID,
		TargetUserID: n.TargetUserID,
		Content:      n.Content,
		CreatedAt:    n.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
	}
}

func toNoteResponseList(notes []HRDNote) []NoteResponse {
	res := make([]NoteResponse, len(notes))
	for i := range notes {
		res[i] = toNoteResponse(&notes[i])
	}
	return res
}

func (h *Handler) ListNotes(c *gin.Context) {
	hrdUserID := middleware.GetUserID(c)
	notes, err := h.svc.ListNotes(hrdUserID)
	if err != nil {
		response.InternalError(c)
		return
	}
	response.Success(c, toNoteResponseList(notes))
}

func (h *Handler) CreateNote(c *gin.Context) {
	var req createNoteRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	hrdUserID := middleware.GetUserID(c)
	note, err := h.svc.CreateNote(hrdUserID, req.TargetType, req.TargetTeamID, req.TargetUserID, req.Content)
	if err != nil {
		response.BadRequest(c, err.Error())
		return
	}

	response.Created(c, toNoteResponse(note))
}

func (h *Handler) DeleteNote(c *gin.Context) {
	id, err := parseID(c, "id")
	if err != nil {
		response.BadRequest(c, "Invalid note ID")
		return
	}

	hrdUserID := middleware.GetUserID(c)
	if err := h.svc.DeleteNote(id, hrdUserID); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Note")
			return
		}
		if err.Error() == "team.repository: delete note: unauthorized" {
			response.Forbidden(c, "You do not own this note")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Note deleted successfully")
}

