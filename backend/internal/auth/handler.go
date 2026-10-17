package auth

import (
	"errors"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/internal/settings"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/response"
	"github.com/wss-builder/backend/pkg/validator"
	"gorm.io/gorm"
)

// Handler holds dependencies for auth HTTP handlers.
type Handler struct {
	svc *Service
}

// NewHandler creates a new auth handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// ─── Request / Response DTOs ──────────────────────────────────────────────────

type loginRequest struct {
	Email    string `json:"email"    binding:"required,email"`
	Password string `json:"password" binding:"required,min=6"`
}

type logoutRequest struct {
	RefreshToken string `json:"refresh_token" binding:"required"`
}

type refreshRequest struct {
	RefreshToken string `json:"refresh_token" binding:"required"`
}

type forgotPasswordRequest struct {
	Email string `json:"email" binding:"required,email"`
}

type sendOTPRequest struct {
	Email string `json:"email" binding:"required,email"`
}

type verifyOTPRequest struct {
	Email string `json:"email" binding:"required,email"`
	Code  string `json:"code"  binding:"required,len=6"`
}

// ─── Handlers ─────────────────────────────────────────────────────────────────

// Login godoc
// @Summary     Login
// @Description Authenticate with email and password. Returns JWT access and refresh tokens.
// @Tags        auth
// @Accept      json
// @Produce     json
// @Param       body body loginRequest true "Login credentials"
// @Success     200  {object} LoginResult
// @Failure     422  {object} response.errorResponse
// @Failure     401  {object} response.errorResponse
// @Router      /auth/login [post]
// func (h *Handler) Login(c *gin.Context) {
func (h *Handler) Login(c *gin.Context) {
	var req loginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	result, err := h.svc.Login(c.Request.Context(), req.Email, req.Password)
	if err != nil {
		if errors.Is(err, ErrInvalidCredentials) {
			response.Unauthorized(c, "Email atau kata sandi tidak cocok. Mohon periksa kembali.")
			return
		}
		if errors.Is(err, ErrUserNotFound) {
			response.Unauthorized(c, "Akun tidak ditemukan atau berstatus tidak aktif.")
			return
		}
		if errors.Is(err, ErrRateLimitCooldown) || errors.Is(err, ErrRateLimitExceeded) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, result, "Kredensial valid. Kode OTP telah dikirim ke email Anda.")
}

// Logout godoc
// @Summary     Logout
// @Description Revoke the provided refresh token.
// @Tags        auth
// @Security    BearerAuth
// @Accept      json
// @Produce     json
// @Param       body body logoutRequest true "Refresh token to revoke"
// @Success     200  {object} map[string]interface{}
// @Failure     422  {object} response.errorResponse
// @Failure     404  {object} response.errorResponse
// @Router      /auth/logout [post]
func (h *Handler) Logout(c *gin.Context) {
	var req logoutRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	if err := h.svc.Logout(req.RefreshToken); err != nil {
		if errors.Is(err, ErrTokenNotFound) {
			response.NotFound(c, "Refresh token")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Logged out successfully")
}

// Refresh godoc
// @Summary     Refresh Token
// @Description Issue a new access token using a valid refresh token.
// @Tags        auth
// @Accept      json
// @Produce     json
// @Param       body body refreshRequest true "Refresh token"
// @Success     200  {object} RefreshResult
// @Failure     401  {object} response.errorResponse
// @Failure     422  {object} response.errorResponse
// @Router      /auth/refresh [post]
func (h *Handler) Refresh(c *gin.Context) {
	var req refreshRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	result, err := h.svc.Refresh(req.RefreshToken)
	if err != nil {
		if errors.Is(err, ErrTokenNotFound) || errors.Is(err, ErrTokenExpiredOrRevoked) {
			response.Unauthorized(c, "Refresh token is invalid, expired or revoked")
			return
		}
		response.InternalError(c)
		return
	}

	response.Success(c, result)
}

// ForgotPassword godoc
// @Summary     Forgot Password
// @Description Request a password reset. MVP: admin resets manually. Phase 2: sends email.
// @Tags        auth
// @Accept      json
// @Produce     json
// @Param       body body forgotPasswordRequest true "Email address"
// @Success     200  {object} map[string]interface{}
// @Failure     422  {object} response.errorResponse
// @Router      /auth/forgot-password [post]
func (h *Handler) ForgotPassword(c *gin.Context) {
	var req forgotPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	// Service always returns nil for MVP (no-op, see service comment)
	_ = h.svc.ForgotPassword(req.Email)

	// Always return 200 regardless to prevent user enumeration
	c.JSON(http.StatusOK, gin.H{
		"success": true,
		"message": "If the email is registered, you will be contacted by your administrator to reset your password.",
	})
}

// Me godoc
// @Summary     Get Current User
// @Description Get the currently authenticated user's profile.
// @Tags        auth
// @Security    BearerAuth
// @Produce     json
// @Success     200 {object} user.User
// @Failure     401 {object} response.errorResponse
// @Router      /auth/me [get]
func (h *Handler) Me(c *gin.Context) {
	userID := middleware.GetUserID(c)

	u, err := h.svc.repo.FindUserByID(userID)
	if err != nil {
		response.InternalError(c)
		return
	}

	response.Success(c, u)
}

// ListSessions lists all active user login sessions.
func (h *Handler) ListSessions(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	perPage, _ := strconv.Atoi(c.DefaultQuery("per_page", "10"))
	if page < 1 { page = 1 }
	if perPage < 1 || perPage > 100 { perPage = 10 }

	sessions, total, err := h.svc.GetActiveSessions(page, perPage)
	if err != nil {
		response.InternalError(c)
		return
	}
	response.SuccessList(c, sessions, response.Meta{Page: page, PerPage: perPage, Total: total})
}

// RevokeSession revokes a specific session token by its ID.
func (h *Handler) RevokeSession(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 64)
	if err != nil {
		response.BadRequest(c, "Invalid session ID")
		return
	}

	if err := h.svc.RevokeSession(uint(id)); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			response.NotFound(c, "Session")
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, nil, "Sesi berhasil dicabut")
}

// SendOTP godoc
// @Summary     Send Login OTP
// @Description Send a 6-digit OTP to the user's email via Resend
// @Tags        auth
// @Accept      json
// @Produce     json
// @Param       body body sendOTPRequest true "Email address"
// @Success     200  {object} map[string]interface{}
// @Failure     422  {object} response.errorResponse
// @Failure     429  {object} response.errorResponse
// @Failure     404  {object} response.errorResponse
// @Router      /auth/otp/send [post]
func (h *Handler) SendOTP(c *gin.Context) {
	var req sendOTPRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	if err := h.svc.SendLoginOTP(c.Request.Context(), req.Email); err != nil {
		if errors.Is(err, ErrUserNotFound) {
			response.NotFound(c, "Akun dengan email tersebut")
			return
		}
		if errors.Is(err, ErrRateLimitCooldown) || errors.Is(err, ErrRateLimitExceeded) {
			response.BadRequest(c, err.Error())
			return
		}
		response.InternalError(c)
		return
	}

	response.SuccessWithMessage(c, gin.H{
		"email":      req.Email,
		"expires_in": 300,
	}, "Kode verifikasi OTP berhasil dikirim ke email Anda")
}

// VerifyOTP godoc
// @Summary     Verify Login OTP
// @Description Validate the 6-digit OTP and login. Returns JWT access and refresh tokens.
// @Tags        auth
// @Accept      json
// @Produce     json
// @Param       body body verifyOTPRequest true "OTP verification payload"
// @Success     200  {object} LoginResult
// @Failure     422  {object} response.errorResponse
// @Failure     400  {object} response.errorResponse
// @Failure     403  {object} response.errorResponse
// @Router      /auth/otp/verify [post]
func (h *Handler) VerifyOTP(c *gin.Context) {
	var req verifyOTPRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.ValidationError(c, validator.ExtractErrors(err))
		return
	}

	result, err := h.svc.VerifyLoginOTP(c.Request.Context(), req.Email, req.Code)
	if err != nil {
		if errors.Is(err, ErrOTPExpired) || errors.Is(err, ErrInvalidOTP) {
			response.BadRequest(c, err.Error())
			return
		}
		if errors.Is(err, ErrTooManyAttempts) {
			response.Forbidden(c, err.Error())
			return
		}
		if errors.Is(err, ErrUserNotFound) {
			response.NotFound(c, "User")
			return
		}
		response.InternalError(c)
		return
	}

	// Audit login activity
	if result.User != nil {
		settings.LogActivityGlobal(c, result.User.ID, result.User.Email, "LOGIN_OTP", "Successful OTP login via Resend", c.ClientIP(), c.Request.UserAgent())
	}

	response.Success(c, result)
}

// RegisterRoutes registers all auth routes onto the given router group.
// The group should be the /api/v1 base group.
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup, authMW gin.HandlerFunc) {
	auth := rg.Group("/auth")
	{
		auth.POST("/login", h.Login)
		auth.POST("/refresh", h.Refresh)
		auth.POST("/forgot-password", h.ForgotPassword)
		auth.POST("/otp/send", h.SendOTP)
		auth.POST("/otp/verify", h.VerifyOTP)

		// Protected routes (require valid access token)
		protected := auth.Group("", authMW)
		{
			protected.POST("/logout", h.Logout)
			protected.GET("/me", h.Me)

			// Admin-only session management routes
			adminOnly := middleware.RequireRole(middleware.RoleAdmin)
			protected.GET("/sessions", adminOnly, h.ListSessions)
			protected.DELETE("/sessions/:id", adminOnly, h.RevokeSession)
		}
	}
}
