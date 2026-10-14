package middleware

import (
	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/pkg/response"
)

const (
	RoleAdmin      = "admin"
	RoleSupervisor = "supervisor"
	RoleCS         = "cs"
	RoleMarketing  = "marketing"
	RoleHRD        = "hrd"
)

// RequireRole returns a Gin middleware that allows only requests from users with one of the allowed roles.
// Must be placed after AuthMiddleware in the handler chain.
//
// Usage:
//
//	adminOnly := middleware.RequireRole(middleware.RoleAdmin)
//	adminOrCS  := middleware.RequireRole(middleware.RoleAdmin, middleware.RoleCS)
func RequireRole(roles ...string) gin.HandlerFunc {
	allowed := make(map[string]struct{}, len(roles))
	for _, r := range roles {
		allowed[r] = struct{}{}
	}

	return func(c *gin.Context) {
		role := GetUserRole(c)
		if _, ok := allowed[role]; !ok {
			response.Forbidden(c, "You do not have permission to access this resource")
			return
		}
		c.Next()
	}
}

// AdminOnly is a pre-built middleware that restricts access to admin users only.
func AdminOnly() gin.HandlerFunc {
	return RequireRole(RoleAdmin)
}

// AdminOrSupervisor allows admin and supervisor roles.
func AdminOrSupervisor() gin.HandlerFunc {
	return RequireRole(RoleAdmin, RoleSupervisor)
}

// AdminOrCS is a pre-built middleware that allows admin, supervisor, and customer service roles.
func AdminOrCS() gin.HandlerFunc {
	return RequireRole(RoleAdmin, RoleSupervisor, RoleCS)
}

// AdminOrHRD is a pre-built middleware that allows both admin and HRD roles.
func AdminOrHRD() gin.HandlerFunc {
	return RequireRole(RoleAdmin, RoleSupervisor, RoleHRD)
}
