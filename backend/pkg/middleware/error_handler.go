package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/logger"
	"github.com/wss-builder/backend/pkg/response"
	"go.uber.org/zap"
)

// Recovery is a centralised panic-recovery middleware that logs the error and
// returns a structured 500 response instead of crashing the server.
// This replaces gin.Recovery() to ensure all errors use our standard response format.
func Recovery() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if rec := recover(); rec != nil {
				logger.Error("panic recovered",
					zap.Any("error", rec),
					zap.String("path", c.Request.URL.Path),
					zap.String("method", c.Request.Method),
				)
				response.InternalError(c)
			}
		}()
		c.Next()
	}
}

// RequestLogger logs each incoming HTTP request with method, path, status, and latency.
func RequestLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()

		status := c.Writer.Status()
		logFn := logger.Info
		if status >= http.StatusInternalServerError {
			logFn = logger.Error
		} else if status >= http.StatusBadRequest {
			logFn = logger.Warn
		}

		logFn("http request",
			zap.String("method", c.Request.Method),
			zap.String("path", c.Request.URL.Path),
			zap.Int("status", status),
			zap.String("ip", c.ClientIP()),
		)
	}
}
