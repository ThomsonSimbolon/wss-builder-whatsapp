package ai

import (
	"errors"
	"net/http"
)

// Custom error types for AI module
var (
	// Quota errors
	ErrQuotaExceeded = &AIError{
		Code:       "QUOTA_EXCEEDED",
		Message:    "Monthly AI quota exceeded",
		HTTPStatus: http.StatusTooManyRequests,
	}

	ErrRateLimited = &AIError{
		Code:       "RATE_LIMITED",
		Message:    "Too many requests. Please try again later.",
		HTTPStatus: http.StatusTooManyRequests,
	}

	ErrDailyLimitExceeded = &AIError{
		Code:       "DAILY_LIMIT_EXCEEDED",
		Message:    "Daily AI usage limit exceeded",
		HTTPStatus: http.StatusTooManyRequests,
	}

	// Generation errors
	ErrGenerationFailed = &AIError{
		Code:       "GENERATION_FAILED",
		Message:    "Failed to generate content",
		HTTPStatus: http.StatusInternalServerError,
	}

	ErrContentTooLong = &AIError{
		Code:       "CONTENT_TOO_LONG",
		Message:    "Generated content exceeds maximum length",
		HTTPStatus: http.StatusUnprocessableEntity,
	}

	ErrInvalidContent = &AIError{
		Code:       "INVALID_CONTENT",
		Message:    "Generated content is invalid",
		HTTPStatus: http.StatusUnprocessableEntity,
	}

	// API errors
	ErrGeminiAPIKeyMissing = &AIError{
		Code:       "API_KEY_MISSING",
		Message:    "AI service API key is not configured",
		HTTPStatus: http.StatusServiceUnavailable,
	}

	ErrGeminiAPIError = &AIError{
		Code:       "AI_SERVICE_ERROR",
		Message:    "AI service returned an error",
		HTTPStatus: http.StatusBadGateway,
	}

	ErrGeminiTimeout = &AIError{
		Code:       "AI_SERVICE_TIMEOUT",
		Message:    "AI service request timed out",
		HTTPStatus: http.StatusGatewayTimeout,
	}

	ErrGeminiQuotaExceeded = &AIError{
		Code:       "AI_SERVICE_QUOTA_EXCEEDED",
		Message:    "AI service quota exceeded",
		HTTPStatus: http.StatusTooManyRequests,
	}

	ErrGeminiRateLimited = &AIError{
		Code:       "AI_SERVICE_RATE_LIMITED",
		Message:    "AI service rate limit exceeded",
		HTTPStatus: http.StatusTooManyRequests,
	}

	ErrGeminiUnauthorized = &AIError{
		Code:       "AI_SERVICE_UNAUTHORIZED",
		Message:    "AI service rejected the configured API key",
		HTTPStatus: http.StatusBadGateway,
	}

	ErrGeminiEndpointNotFound = &AIError{
		Code:       "AI_SERVICE_ENDPOINT_NOT_FOUND",
		Message:    "AI service endpoint not found. Check GEMINI_BASE_URL and GEMINI_MODEL.",
		HTTPStatus: http.StatusBadGateway,
	}

	ErrGeminiModelNotFound = &AIError{
		Code:       "AI_SERVICE_MODEL_NOT_FOUND",
		Message:    "AI model is not available on this provider. Check GEMINI_MODEL.",
		HTTPStatus: http.StatusBadGateway,
	}

	ErrGeminiUnavailable = &AIError{
		Code:       "AI_SERVICE_UNAVAILABLE",
		Message:    "AI service is unreachable",
		HTTPStatus: http.StatusServiceUnavailable,
	}

	// Validation errors
	ErrInvalidPurpose = &AIError{
		Code:       "INVALID_PURPOSE",
		Message:    "Purpose must be between 5 and 500 characters",
		HTTPStatus: http.StatusBadRequest,
	}

	ErrInvalidCategory = &AIError{
		Code:       "INVALID_CATEGORY",
		Message:    "Invalid category specified",
		HTTPStatus: http.StatusBadRequest,
	}

	ErrInvalidTone = &AIError{
		Code:       "INVALID_TONE",
		Message:    "Invalid tone specified",
		HTTPStatus: http.StatusBadRequest,
	}

	ErrInvalidLength = &AIError{
		Code:       "INVALID_LENGTH",
		Message:    "Invalid length specified",
		HTTPStatus: http.StatusBadRequest,
	}

	ErrTooManyVariables = &AIError{
		Code:       "TOO_MANY_VARIABLES",
		Message:    "Maximum 10 variables allowed",
		HTTPStatus: http.StatusBadRequest,
	}

	ErrInvalidVariableFormat = &AIError{
		Code:       "INVALID_VARIABLE_FORMAT",
		Message:    "Variable names must be in UPPERCASE_SNAKE_CASE format",
		HTTPStatus: http.StatusBadRequest,
	}

	// Permission errors
	ErrFeatureDisabled = &AIError{
		Code:       "FEATURE_DISABLED",
		Message:    "This AI feature is currently disabled",
		HTTPStatus: http.StatusForbidden,
	}

	ErrQuotaDisabled = &AIError{
		Code:       "AI_QUOTA_DISABLED",
		Message:    "AI quota is disabled for this user",
		HTTPStatus: http.StatusForbidden,
	}

	// User errors
	ErrUserNotFound = &AIError{
		Code:       "USER_NOT_FOUND",
		Message:    "User not found",
		HTTPStatus: http.StatusNotFound,
	}

	ErrCannotResetOwnQuota = &AIError{
		Code:       "CANNOT_RESET_OWN_QUOTA",
		Message:    "Cannot reset your own quota",
		HTTPStatus: http.StatusForbidden,
	}
)

// AIError represents a structured AI module error
type AIError struct {
	Code       string `json:"code"`
	Message    string `json:"message"`
	HTTPStatus int    `json:"-"`
	Details    any    `json:"details,omitempty"`
}

func (e *AIError) Error() string {
	return e.Message
}

// WithDetails returns a copy of the error with additional details
func (e *AIError) WithDetails(details any) *AIError {
	return &AIError{
		Code:       e.Code,
		Message:    e.Message,
		HTTPStatus: e.HTTPStatus,
		Details:    details,
	}
}

// WithMessage returns a copy of the error with a custom message
func (e *AIError) WithMessage(msg string) *AIError {
	return &AIError{
		Code:       e.Code,
		Message:    msg,
		HTTPStatus: e.HTTPStatus,
		Details:    e.Details,
	}
}

// Is checks if the error matches the target
func (e *AIError) Is(target error) bool {
	var aiErr *AIError
	if errors.As(target, &aiErr) {
		return e.Code == aiErr.Code
	}
	return false
}

// WrapError wraps a standard error with an AI error code
func WrapError(err error, aiErr *AIError) error {
	return &wrappedError{
		err:    err,
		aiErr:  aiErr,
		Code:   aiErr.Code,
	}
}

type wrappedError struct {
	err   error
	aiErr *AIError
	Code  string
}

func (e *wrappedError) Error() string {
	return e.aiErr.Message
}

func (e *wrappedError) Unwrap() error {
	return e.err
}

func (e *wrappedError) Is(target error) bool {
	var aiErr *AIError
	if errors.As(target, &aiErr) {
		return e.Code == aiErr.Code
	}
	return errors.Is(e.err, target)
}
