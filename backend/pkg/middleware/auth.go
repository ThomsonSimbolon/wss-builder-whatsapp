package middleware

import (
	"errors"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/wss-builder/backend/pkg/response"
)

const (
	// ContextUserID is the key used to store the authenticated user's ID in the Gin context.
	ContextUserID = "userID"
	// ContextUserRole is the key used to store the authenticated user's role in the Gin context.
	ContextUserRole = "userRole"
)

// Claims defines the JWT payload structure.
type Claims struct {
	UserID uint   `json:"user_id"`
	Role   string `json:"role"`
	jwt.RegisteredClaims
}

// APIKeyValidator is a decoupled function variable to validate API keys without circular package dependencies.
var APIKeyValidator func(key string) (uint, string, error)

// AuthMiddleware validates the Bearer JWT token or X-API-Key header on incoming requests.
// It sets ContextUserID and ContextUserRole in the Gin context for downstream handlers.
func AuthMiddleware(accessSecret string) gin.HandlerFunc {
	return func(c *gin.Context) {
		// 1. Check if X-API-Key header is present for programmatic API access
		apiKey := c.GetHeader("X-API-Key")
		if apiKey != "" {
			if APIKeyValidator == nil {
				response.Unauthorized(c, "API Key authentication is not configured")
				return
			}
			userID, role, err := APIKeyValidator(apiKey)
			if err != nil {
				response.Unauthorized(c, "Invalid API Key")
				return
			}
			c.Set(ContextUserID, userID)
			c.Set(ContextUserRole, role)
			c.Next()
			return
		}

		// 2. Authorization Bearer token or query token (for SSE EventSource)
		var tokenStr string
		authHeader := c.GetHeader("Authorization")
		if authHeader != "" {
			parts := strings.SplitN(authHeader, " ", 2)
			if len(parts) == 2 && strings.EqualFold(parts[0], "Bearer") {
				tokenStr = parts[1]
			}
		} else if queryToken := c.Query("token"); queryToken != "" {
			tokenStr = queryToken
		}

		if tokenStr == "" {
			response.Unauthorized(c, "Authorization header, X-API-Key, or token parameter is required")
			return
		}
		claims := &Claims{}

		token, err := jwt.ParseWithClaims(tokenStr, claims, func(t *jwt.Token) (interface{}, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, errors.New("unexpected signing method")
			}
			return []byte(accessSecret), nil
		})

		if err != nil || !token.Valid {
			response.Unauthorized(c, "Invalid or expired token")
			return
		}

		c.Set(ContextUserID, claims.UserID)
		c.Set(ContextUserRole, claims.Role)
		c.Next()
	}
}

// GetUserID extracts the authenticated user ID from the Gin context.
func GetUserID(c *gin.Context) uint {
	id, _ := c.Get(ContextUserID)
	uid, _ := id.(uint)
	return uid
}

// GetUserRole extracts the authenticated user role from the Gin context.
func GetUserRole(c *gin.Context) string {
	role, _ := c.Get(ContextUserRole)
	r, _ := role.(string)
	return r
}
