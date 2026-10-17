package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"github.com/wss-builder/backend/internal/user"
	"github.com/wss-builder/backend/pkg/config"
	"github.com/wss-builder/backend/pkg/mail"
	"github.com/wss-builder/backend/pkg/middleware"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Service contains all business logic for the auth domain.
type Service struct {
	repo       *Repository
	cfg        *config.JWTConfig
	redis      *redis.Client
	mailClient mail.Mailer
}

// NewService creates a new auth service.
func NewService(repo *Repository, cfg *config.JWTConfig, redis *redis.Client, mailClient mail.Mailer) *Service {
	return &Service{
		repo:       repo,
		cfg:        cfg,
		redis:      redis,
		mailClient: mailClient,
	}
}

// LoginResult holds the tokens or MFA challenge returned after login.
type LoginResult struct {
	AccessToken  string     `json:"access_token,omitempty"`
	RefreshToken string     `json:"refresh_token,omitempty"`
	ExpiresAt    time.Time  `json:"expires_at,omitempty"`
	User         *user.User `json:"user,omitempty"`
	MFARequired  bool       `json:"mfa_required"`
	Email        string     `json:"email,omitempty"`
	ExpiresIn    int        `json:"expires_in,omitempty"`
}

// Login validates credentials and initiates the 2FA OTP flow via email.
func (s *Service) Login(ctx context.Context, email, password string) (*LoginResult, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	u, err := s.repo.FindUserByEmail(email)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidCredentials
		}
		return nil, fmt.Errorf("auth.service: login: %w", err)
	}

	if !u.IsActive {
		return nil, ErrUserNotFound
	}

	if err := bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(password)); err != nil {
		return nil, ErrInvalidCredentials
	}

	// Password is correct -> Trigger 2FA OTP dispatch to user's registered email
	if err := s.SendLoginOTP(ctx, u.Email); err != nil {
		return nil, fmt.Errorf("auth.service: send 2fa otp: %w", err)
	}

	return &LoginResult{
		MFARequired: true,
		Email:       u.Email,
		ExpiresIn:   300,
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

// ─── OTP Authentication (Resend) ──────────────────────────────────────────

type otpData struct {
	CodeHash  string `json:"code_hash"`
	Attempts  int    `json:"attempts"`
	CreatedAt int64  `json:"created_at"`
}

// SendLoginOTP generates a 6-digit OTP, saves it to Redis with 5m TTL, and sends it via Resend.
func (s *Service) SendLoginOTP(ctx context.Context, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))

	// 1. Verify user exists and is active
	u, err := s.repo.FindUserByEmail(email)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrUserNotFound
		}
		return fmt.Errorf("auth.service: send otp - find user: %w", err)
	}
	if !u.IsActive {
		return ErrUserNotFound
	}

	// 2. Rate limiting via Redis
	if s.redis != nil {
		cooldownKey := fmt.Sprintf("cooldown:otp:%s", email)
		cooldown, _ := s.redis.Get(ctx, cooldownKey).Result()
		if cooldown != "" {
			return ErrRateLimitCooldown
		}

		rateKey := fmt.Sprintf("ratelimit:otp:%s", email)
		count, _ := s.redis.Incr(ctx, rateKey).Result()
		if count == 1 {
			s.redis.Expire(ctx, rateKey, 10*time.Minute)
		}
		if count > 5 {
			return ErrRateLimitExceeded
		}
	}

	// 3. Generate 6-digit cryptographically secure OTP
	otpCode, err := generateSecureOTP()
	if err != nil {
		return fmt.Errorf("auth.service: generate otp: %w", err)
	}

	// 4. Save hashed OTP to Redis with 5-minute TTL
	if s.redis != nil {
		data := otpData{
			CodeHash:  hashOTP(otpCode),
			Attempts:  0,
			CreatedAt: time.Now().Unix(),
		}
		bytesData, _ := json.Marshal(data)
		otpKey := fmt.Sprintf("auth:otp:%s", email)
		if err := s.redis.Set(ctx, otpKey, string(bytesData), 5*time.Minute).Err(); err != nil {
			return fmt.Errorf("auth.service: save otp to redis: %w", err)
		}

		// Set 60-second cooldown between resends
		s.redis.Set(ctx, fmt.Sprintf("cooldown:otp:%s", email), "1", 60*time.Second)
	}

	// 5. Send Email via Resend
	if s.mailClient != nil {
		if err := s.mailClient.SendOTPEmail(ctx, email, otpCode); err != nil {
			return fmt.Errorf("auth.service: dispatch email via resend: %w", err)
		}
	}

	return nil
}

// VerifyLoginOTP validates the submitted 6-digit OTP and generates access + refresh tokens.
func (s *Service) VerifyLoginOTP(ctx context.Context, email, code string) (*LoginResult, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	code = strings.TrimSpace(code)

	if s.redis == nil {
		return nil, errors.New("redis service unavailable")
	}

	otpKey := fmt.Sprintf("auth:otp:%s", email)
	raw, err := s.redis.Get(ctx, otpKey).Result()
	if err != nil {
		return nil, ErrOTPExpired
	}

	var data otpData
	if err := json.Unmarshal([]byte(raw), &data); err != nil {
		return nil, ErrOTPExpired
	}

	// Check attempt limits
	if data.Attempts >= 5 {
		s.redis.Del(ctx, otpKey)
		return nil, ErrTooManyAttempts
	}

	inputHash := hashOTP(code)
	if data.CodeHash != inputHash {
		data.Attempts++
		updatedBytes, _ := json.Marshal(data)
		ttl, _ := s.redis.TTL(ctx, otpKey).Result()
		if ttl > 0 {
			s.redis.Set(ctx, otpKey, string(updatedBytes), ttl)
		}
		return nil, ErrInvalidOTP
	}

	// OTP Validated: remove single-use token immediately
	s.redis.Del(ctx, otpKey)

	// Fetch user details
	u, err := s.repo.FindUserByEmail(email)
	if err != nil {
		return nil, fmt.Errorf("auth.service: verify otp - find user: %w", err)
	}

	accessToken, accessExpiry, err := s.issueAccessToken(u)
	if err != nil {
		return nil, fmt.Errorf("auth.service: issue access token: %w", err)
	}

	refreshTokenStr, err := s.issueRefreshToken(u)
	if err != nil {
		return nil, fmt.Errorf("auth.service: issue refresh token: %w", err)
	}

	_ = s.repo.UpdateLastLogin(u.ID)

	return &LoginResult{
		AccessToken:  accessToken,
		RefreshToken: refreshTokenStr,
		ExpiresAt:    accessExpiry,
		User:         u,
	}, nil
}

func generateSecureOTP() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

func hashOTP(code string) string {
	h := sha256.Sum256([]byte(code))
	return hex.EncodeToString(h[:])
}

// ─── Sentinel errors ──────────────────────────────────────────────────────────

// ErrInvalidCredentials is returned when email/password does not match.
var ErrInvalidCredentials = errors.New("invalid email or password")

// ErrTokenExpiredOrRevoked is returned when a refresh token is no longer usable.
var ErrTokenExpiredOrRevoked = errors.New("token is expired or revoked")

// ErrUserNotFound is returned when email is not registered or account inactive.
var ErrUserNotFound = errors.New("akun tidak ditemukan atau berstatus tidak aktif")

// ErrRateLimitCooldown is returned when OTP was requested within cooldown period.
var ErrRateLimitCooldown = errors.New("mohon tunggu 60 detik sebelum meminta kode baru")

// ErrRateLimitExceeded is returned when too many requests were made within 10 minutes.
var ErrRateLimitExceeded = errors.New("terlalu banyak permintaan OTP, silakan coba lagi beberapa saat lagi")

// ErrOTPExpired is returned when the OTP code expired or is not found.
var ErrOTPExpired = errors.New("kode OTP telah kedaluwarsa atau tidak valid")

// ErrInvalidOTP is returned when the entered OTP does not match.
var ErrInvalidOTP = errors.New("kode verifikasi yang Anda masukkan salah")

// ErrTooManyAttempts is returned when the user exceeds maximum attempts.
var ErrTooManyAttempts = errors.New("terlalu banyak percobaan salah, kode dibatalkan. Silakan minta kode baru")

