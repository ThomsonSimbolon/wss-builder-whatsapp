package middleware

import (
	"net/http"
	"os"
	"strings"

	"github.com/gin-gonic/gin"
)

// CORS returns a middleware that handles Cross-Origin Resource Sharing (CORS).
// Allowed origins can be configured via CORS_ALLOWED_ORIGINS environment variable
// as comma-separated origins (e.g. "http://localhost:3000,https://app.example.com").
// If omitted, defaults to allowing http://localhost:3000 and matching the request origin in dev.
func CORS() gin.HandlerFunc {
	originsEnv := os.Getenv("CORS_ALLOWED_ORIGINS")
	var configuredOrigins []string
	if originsEnv != "" {
		for _, o := range strings.Split(originsEnv, ",") {
			trimmed := strings.TrimSpace(o)
			if trimmed != "" {
				configuredOrigins = append(configuredOrigins, trimmed)
			}
		}
	}

	return func(c *gin.Context) {
		reqOrigin := c.GetHeader("Origin")
		allowOrigin := ""

		if len(configuredOrigins) > 0 {
			for _, o := range configuredOrigins {
				if o == "*" || o == reqOrigin {
					allowOrigin = reqOrigin
					break
				}
			}
		} else {
			// Default fallback for development
			if reqOrigin != "" {
				allowOrigin = reqOrigin
			} else {
				allowOrigin = "http://localhost:3000"
			}
		}

		if allowOrigin != "" {
			c.Writer.Header().Set("Access-Control-Allow-Origin", allowOrigin)
			c.Writer.Header().Set("Access-Control-Allow-Credentials", "true")
		}

		c.Writer.Header().Set("Access-Control-Allow-Headers", "Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization, accept, origin, Cache-Control, X-Requested-With, X-API-Key")
		c.Writer.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS, GET, PUT, DELETE, PATCH")

		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}
