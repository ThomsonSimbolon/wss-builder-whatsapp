package auth

import (
	"errors"
	"fmt"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/wss-builder/backend/internal/user"
	"github.com/wss-builder/backend/pkg/config"
	"github.com/wss-builder/backend/pkg/middleware"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Service contains all business logic for the auth domain.
type Service struct {
	repo *Repository
	cfg  *config.JWTConfig
}

// NewService creates a new auth service.
func NewService(repo *Repository, cfg *config.JWTConfig) *Service {
	return &Service{repo: repo, cfg: cfg}
}

// LoginResult holds the tokens returned after a successful login.
type LoginResult struct {
	AccessToken  string     `json:"access_token"`
	RefreshToken string     `json:"refresh_token"`
	ExpiresAt    time.Time  `json:"expires_at"` // Access token expiry
	User         *user.User `json:"user"`
}

// Login validates credentials and issues access + refresh tokens.
func (s *Service) Login(email, password string) (*LoginResult, error) {
	u, err := s.repo.FindUserByEmail(email)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidCredentials
		}
		return nil, fmt.Errorf("auth.service: login: %w", err)
	}

	if err := bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(password)); err != nil {
		return nil, ErrInvalidCredentials
	}

	accessToken, accessExpiry, err := s.issueAccessToken(u)
	if err != nil {
		return nil, fmt.Errorf("auth.service: issue access token: %w", err)
	}

	refreshTokenStr, err := s.issueRefreshToken(u)
	if err != nil {
		return nil, fmt.Errorf("auth.service: issue refresh token: %w", err)
	}

	// Update last login timestamp (best effort — don't fail login if this errors)
	_ = s.repo.UpdateLastLogin(u.ID)

	return &LoginResult{
		AccessToken:  accessToken,
		RefreshToken: refreshTokenStr,
		ExpiresAt:    accessExpiry,
		User:         u,
	}, nil
}

// Logout revokes the given refresh token.
func (s *Service) Logout(refreshToken string) error {
	if err := s.repo.RevokeRefreshToken(refreshToken); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrTokenNotFound
		}
		return fmt.Errorf("auth.service: logout: %w", err)
	}
	return nil
}

// RefreshResult holds a new access token issued from a valid refresh token.
type RefreshResult struct {
	AccessToken string    `json:"access_token"`
	ExpiresAt   time.Time `json:"expires_at"`
}

// Refresh validates a refresh token and issues a new access token.
func (s *Service) Refresh(refreshTokenStr string) (*RefreshResult, error) {
	rt, err := s.repo.FindRefreshToken(refreshTokenStr)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTokenNotFound
		}
		return nil, fmt.Errorf("auth.service: refresh: %w", err)
	}

	if !rt.IsValid() {
		return nil, ErrTokenExpiredOrRevoked
	}

	u, err := s.repo.FindUserByID(rt.UserID)
	if err != nil {
		return nil, fmt.Errorf("auth.service: refresh – find user: %w", err)
	}

	accessToken, accessExpiry, err := s.issueAccessToken(u)
	if err != nil {
		return nil, fmt.Errorf("auth.service: refresh – issue token: %w", err)
	}

	return &RefreshResult{
		AccessToken: accessToken,
		ExpiresAt:   accessExpiry,
	}, nil
}

// ForgotPassword initiates a password reset for the given email.
// MVP implementation: Admin resets password manually via PUT /users/:id/reset-password.
// This endpoint exists for future SMTP integration (Phase 2).
// For now it returns a generic success response regardless of whether the email exists
// (to avoid user enumeration attacks).
func (s *Service) ForgotPassword(email string) error {
	// Phase 2: look up user, generate reset token, send email via SMTP.
	// For MVP: no-op — admin must reset password manually.
	// We do NOT reveal whether the email exists (security best practice).
	_ = email
	return nil
}

// ─── Private helpers ──────────────────────────────────────────────────────────

func (s *Service) issueAccessToken(u *user.User) (string, time.Time, error) {
	expiry := time.Now().Add(s.cfg.AccessExpiry)

	claims := &middleware.Claims{
		UserID: u.ID,
		Role:   u.Role,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   fmt.Sprintf("%d", u.ID),
			ExpiresAt: jwt.NewNumericDate(expiry),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString([]byte(s.cfg.AccessSecret))
	if err != nil {
		return "", time.Time{}, fmt.Errorf("sign access token: %w", err)
	}

	return signed, expiry, nil
}

func (s *Service) issueRefreshToken(u *user.User) (string, error) {
	tokenStr := uuid.NewString() // cryptographically random UUID
	expiry := time.Now().Add(s.cfg.RefreshExpiry)

	rt := &RefreshToken{
		UserID:    u.ID,
		Token:     tokenStr,
		ExpiresAt: expiry,
	}

	if err := s.repo.CreateRefreshToken(rt); err != nil {
		return "", fmt.Errorf("create refresh token record: %w", err)
	}

	return tokenStr, nil
}

// GetActiveSessions lists all active user login sessions.
func (s *Service) GetActiveSessions(page, perPage int) ([]ActiveSession, int64, error) {
	return s.repo.ListActiveSessions(page, perPage)
}

// RevokeSession revokes a specific session token by its database ID.
func (s *Service) RevokeSession(id uint) error {
	return s.repo.RevokeSessionByID(id)
}

// ─── Sentinel errors ──────────────────────────────────────────────────────────

// ErrInvalidCredentials is returned when email/password does not match.
var ErrInvalidCredentials = errors.New("invalid email or password")

// ErrTokenExpiredOrRevoked is returned when a refresh token is no longer usable.
var ErrTokenExpiredOrRevoked = errors.New("token is expired or revoked")
