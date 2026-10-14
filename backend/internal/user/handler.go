package user

import (
	"errors"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
	"gorm.io/gorm"
)

// Handler holds dependencies for user HTTP handlers.
type Handler struct {
	svc *Service
}

// NewHandler creates a new user handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// ─── Request DTOs ─────────────────────────────────────────────────────────────

type createUserRequest struct {
	Name     string `json:"name"     binding:"required,min=2,max=255"`
	Email    string `json:"email"    binding:"required,email"`
	Password string `json:"password" binding:"required,min=8"`
	Role     string `json:"role"     binding:"required,oneof=admin cs marketing hrd supervisor"`
}

type updateUserRequest struct {
	Name     *string `json:"name"      binding:"omitempty,min=2,max=255"`
	Email    *string `json:"email"     binding:"omitempty,email"`
	Role     *string `json:"role"      binding:"omitempty,oneof=admin cs marketing hrd supervisor"`
	IsActive *bool   `json:"is_active"`
}

type resetPasswordRequest struct {
	Password string `json:"password" binding:"required,min=8"`
}

type updateProfileRequest struct {
	Name string `json:"name" binding:"required,min=2,max=255"`
}

type updatePresenceRequest struct {
	Status string `json:"status" binding:"required,oneof=online away busy offline"`
}

// UserResponse defines the client-facing user payload with lowercase 'id' properties.
type UserResponse struct {
	ID             uint   `json:"id"`
	Name           string `json:"name"`
	Email          string `json:"email"`
	Role           string `json:"role"`
	IsActive       bool   `json:"is_active"`
	PresenceStatus string `json:"presence_status"`
	LastLoginAt    string `json:"last_login_at,omitempty"`
	TeamID         *uint  `json:"team_id,omitempty"`
	CreatedAt      string `json:"createdAt"`
	UpdatedAt      string `json:"updatedAt"`
}

func toUserResponse(u *User) UserResponse {
	var lastLogin string
	if u.LastLoginAt != nil {
		lastLogin = u.LastLoginAt.Format("2006-01-02T15:04:05Z07:00")
	}

	presence := u.PresenceStatus
	if presence == "" {
		presence = "offline"
	}

	return UserResponse{
		ID:             u.ID,
		Name:           u.Name,
		Email:          u.Email,
		Role:           u.Role,
		IsActive:       u.IsActive,
		PresenceStatus: presence,
		LastLoginAt:    lastLogin,
		TeamID:         u.TeamID,
		CreatedAt:      u.CreatedAt.Format("2006-01-02T15:04:05Z07:00"),
		UpdatedAt:      u.UpdatedAt.Format("2006-01-02T15:04:05Z07:00"),
	}
}

func toUserResponseList(users []User) []UserResponse {
	res := make([]UserResponse, len(users))
	for i := range users {
		res[i] = toUserResponse(&users[i])
	}
	return res
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

// List godoc
// @Summary     List Users
// @Description Paginated list of all users. Admin only.
// @Tags        users
// @Security    BearerAuth
// @Produce     json
// @Param       page     query int    false "Page number (default: 1)"
// @Param       per_page query int    false "Items per page (default: 20)"
// @Param       search   query string false "Search by name or email"
// @Param       role     query string false "Filter by role"
// @Success     200 {array} UserResponse
// @Router      /users [get]
func (h *Handler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "20"))
	if page < 1 {
		page = 1
	}
	if perPage < 1 || perPage > 100 {
		perPage = 20
	}

	users, total, err := h.svc.List(ListParams{
		Page:    page,
		PerPage: perPage,
		Search:  c.Query("search"),
		Role:    c.Query("role"),
	})
	if err != nil {
		response.InternalError(c)
		return
	}

	response.SuccessList(c, toUserResponseList(users), response.Meta{
		Page:    page,
		PerPage: perPage,
		Total:   total,
	})
}

// GetByID godoc
// @Summary     Get User
// @Description Get user detail by ID. Admin only.
// @Tags        users
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "User ID"
// @Success     200 {object} UserResponse
// @Failure     404 {object} response.errorResponse
// @Router      /users/{id} [get]
func (h *Handler) GetByID(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid user ID")
		return
	}

	u, err := h.svc.GetByID(id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "User")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, toUserResponse(u))
}

// Create godoc
// @Summary     Create User
// @Description Create a new user account. Admin only.
// @Tags        users
// @Security    BearerAuth
// @Accept      json
// @Produce     json
// @Param       body body createUserRequest true "User data"
// @Success     201 {object} UserResponse
// @Failure     409 {object} response.errorResponse
// @Failure     422 {object} response.errorResponse
// @Router      /users [post]
func (h *Handler) Create(c *gin.Context) {
	var req createUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	u, err := h.svc.Create(CreateUserInput{
		Name:     req.Name,
		Email:    req.Email,
		Password: req.Password,
		Role:     req.Role,
	})
	if err != nil {
		if errors.Is(err, ErrEmailTaken) {
			response.Conflict(c, "Email address is already in use")
			return
		}
		response.InternalError(c)
		return
	}

	response.Created(c, toUserResponse(u))
}

// Update godoc
// @Summary     Update User
// @Description Update user data (partial update). Admin only.
// @Tags        users
// @Security    BearerAuth
// @Accept      json
// @Produce     json
// @Param       id   path int              true "User ID"
// @Param       body body updateUserRequest true "Fields to update"
// @Success     200 {object} UserResponse
// @Failure     404 {object} response.errorResponse
// @Failure     409 {object} response.errorResponse
// @Router      /users/{id} [put]
func (h *Handler) Update(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid user ID")
		return
	}

	var req updateUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	requesterID := middleware.GetUserID(c)
	u, err := h.svc.Update(id, UpdateUserInput{
		Name:     req.Name,
		Email:    req.Email,
		Role:     req.Role,
		IsActive: req.IsActive,
	}, requesterID)
	if err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			response.NotFound(c, "User")
		case errors.Is(err, ErrEmailTaken):
			response.Conflict(c, "Email address is already in use")
		case errors.Is(err, ErrInvalidRole):
			response.BadRequest(c, err.Error())
		default:
			response.InternalError(c)
		}
		return
	}

	response.Success(c, toUserResponse(u))
}

// Delete godoc
// @Summary     Delete User
// @Description Soft-delete a user. Admin only. Cannot delete self.
// @Tags        users
// @Security    BearerAuth
// @Produce     json
// @Param       id path int true "User ID"
// @Success     200 {object} map[string]interface{}
// @Failure     403 {object} response.errorResponse
// @Failure     404 {object} response.errorResponse
// @Router      /users/{id} [delete]
func (h *Handler) Delete(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid user ID")
		return
	}

	requesterID := middleware.GetUserID(c)
	if err := h.svc.Delete(id, requesterID); err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			response.NotFound(c, "User")
		case errors.Is(err, ErrSelfDelete):
			response.Forbidden(c, err.Error())
		default:
			response.InternalError(c)
		}
		return
	}

	response.SuccessWithMessage(c, nil, "User deleted successfully")
}

// ResetPassword godoc
// @Summary     Reset User Password
// @Description Admin sets a new password for a user.
// @Tags        users
// @Security    BearerAuth
// @Accept      json
// @Produce     json
// @Param       id   path int                  true "User ID"
// @Param       body body resetPasswordRequest true "New password"
// @Success     200  {object} map[string]interface{}
// @Failure     404  {object} response.errorResponse
// @Router      /users/{id}/reset-password [post]
func (h *Handler) ResetPassword(c *gin.Context) {
	id, err := parseID(c)
	if err != nil {
		response.BadRequest(c, "Invalid user ID")
		return
	}

	var req resetPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	if err := h.svc.ResetPassword(id, req.Password); err != nil {
		if errors.Is(err, ErrNotFound) {
			response.NotFound(c, "User")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Password reset successfully")
}

// GetMe godoc
// @Summary     Get My Profile
// @Description Get the authenticated user's own profile.
// @Tags        users
// @Security    BearerAuth
// @Produce     json
// @Success     200 {object} UserResponse
// @Router      /users/me [get]
func (h *Handler) GetMe(c *gin.Context) {
	id := middleware.GetUserID(c)

	u, err := h.svc.GetByID(id)
	if err != nil {
		response.InternalError(c)
		return
	}

	response.Success(c, toUserResponse(u))
}

// UpdateMe godoc
// @Summary     Update My Profile
// @Description Update the authenticated user's own display name.
// @Tags        users
// @Security    BearerAuth
// @Accept      json
// @Produce     json
// @Param       body body updateProfileRequest true "Profile data"
// @Success     200 {object} UserResponse
// @Router      /users/me [put]
func (h *Handler) UpdateMe(c *gin.Context) {
	id := middleware.GetUserID(c)

	var req updateProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	u, err := h.svc.UpdateOwnProfile(id, req.Name)
	if err != nil {
		response.InternalError(c)
		return
	}

	response.Success(c, toUserResponse(u))
}

// UpdateMyPresence godoc
// @Summary     Update My Presence
// @Description Update the authenticated user's presence status (online, away, busy, offline).
// @Tags        users
// @Security    BearerAuth
// @Accept      json
// @Produce     json
// @Param       body body updatePresenceRequest true "Presence status"
// @Success     200 {object} UserResponse
// @Router      /users/me/presence [put]
func (h *Handler) UpdateMyPresence(c *gin.Context) {
	id := middleware.GetUserID(c)

	var req updatePresenceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	if err := h.svc.UpdatePresence(id, req.Status); err != nil {
		response.BadRequest(c, err.Error())
		return
	}

	u, err := h.svc.GetByID(id)
	if err != nil {
		response.InternalError(c)
		return
	}

	response.Success(c, toUserResponse(u))
}

// RegisterRoutes registers all user management routes.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc, adminOnly gin.HandlerFunc, adminOrHrd gin.HandlerFunc) {
	users := rg.Group("/users", authMW)
	{
		// Self-service routes (Admin, CS, Marketing, HRD)
		users.GET("/me", h.GetMe)
		users.PUT("/me", h.UpdateMe)
		users.PUT("/me/presence", h.UpdateMyPresence)

		// List users allowed for Admin and HRD (for team assignment and evaluations)
		users.GET("", adminOrHrd, h.List)

		// Admin-only routes for mutations
		users.POST("", adminOnly, h.Create)
		users.GET("/:id", adminOnly, h.GetByID)
		users.PUT("/:id", adminOnly, h.Update)
		users.DELETE("/:id", adminOnly, h.Delete)
		users.POST("/:id/reset-password", adminOnly, h.ResetPassword)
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

// ErrNotFound re-exported for handler use
var _ = errors.New // ensure errors package used
var _ = gorm.ErrRecordNotFound
