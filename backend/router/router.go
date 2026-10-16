package router

import (
	"github.com/gin-gonic/gin"
	"github.com/wss-builder/backend/internal/ai"
	"github.com/wss-builder/backend/internal/analytics"
	"github.com/wss-builder/backend/internal/antiban"
	"github.com/wss-builder/backend/internal/auth"
	"github.com/wss-builder/backend/internal/campaign"
	"github.com/wss-builder/backend/internal/contact"
	"github.com/wss-builder/backend/internal/customer"
	"github.com/wss-builder/backend/internal/device"
	"github.com/wss-builder/backend/internal/inbox"
	"github.com/wss-builder/backend/internal/media"
	"github.com/wss-builder/backend/internal/notification"
	"github.com/wss-builder/backend/internal/quickreply"
	"github.com/wss-builder/backend/internal/settings"
	"github.com/wss-builder/backend/internal/team"
	"github.com/wss-builder/backend/internal/template"
	"github.com/wss-builder/backend/internal/ticket"
	"github.com/wss-builder/backend/internal/user"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/sse"
	"gorm.io/gorm"
)

// Handlers groups all domain handlers for dependency injection.
type Handlers struct {
	Auth         *auth.Handler
	User         *user.Handler
	Device       *device.Handler
	Contact      *contact.Handler
	Customer     *customer.Handler
	Inbox        *inbox.Handler
	Media        *media.Handler
	Notification *notification.Handler
	Team         *team.Handler
	QuickReply   *quickreply.Handler
	Template     *template.Handler
	Campaign     *campaign.Handler
	Settings     *settings.Handler
	Analytics    *analytics.Handler
	AntiBan      *antiban.Handler
	Ticket       *ticket.Handler
	AI           *ai.Handler
	DB           *gorm.DB
}

// Register wires all domain routes onto the Gin engine.
// Register wires all domain routes onto the Gin engine.
func Register(engine *gin.Engine, h *Handlers, accessSecret string) {
	authMW     := middleware.AuthMiddleware(accessSecret)
	adminOnly  := middleware.AdminOnly()
	adminOrCS  := middleware.AdminOrCS()
	adminOrHRD := middleware.AdminOrHRD()

	// 1. Standard API version prefix (/api/v1/...)
	v1 := engine.Group("/api/v1")
	registerGroup(v1, h, authMW, adminOnly, adminOrCS, adminOrHRD)

	// 2. Next.js Frontend compatibility prefix (/api/v1/api/...)
	// Since frontend queries still append '/api/...' to NEXT_PUBLIC_API_BASE_URL
	v1Api := engine.Group("/api/v1/api")
	registerGroup(v1Api, h, authMW, adminOnly, adminOrCS, adminOrHRD)
}

func registerGroup(group *gin.RouterGroup, h *Handlers, authMW, adminOnly, adminOrCS, adminOrHRD gin.HandlerFunc) {
	h.Auth.RegisterRoutes(group, authMW)
	group.GET("/dashboard/stats", authMW, h.GetDashboardStats)
	h.User.RegisterRoutes(group, authMW, adminOnly, adminOrHRD)
	h.Device.RegisterRoutes(group, authMW, adminOnly, adminOrCS)
	h.Contact.RegisterRoutes(group, authMW, adminOnly, adminOrCS)
	h.Customer.RegisterRoutes(group, authMW)
	h.Inbox.RegisterRoutes(group, authMW, adminOrCS)
	h.Media.RegisterRoutes(group, authMW)

	// Cross-domain route
	group.GET("/customers/:id/history", authMW, middleware.RequireRole(middleware.RoleAdmin, middleware.RoleCS, middleware.RoleHRD, middleware.RoleMarketing), h.Inbox.GetCustomerHistory)

	// Real-time Server-Sent Events stream for live dashboard & inbox updates
	group.GET("/events/stream", authMW, func(c *gin.Context) {
		if broker := sse.GetBroker(); broker != nil {
			broker.StreamHandler(c)
		} else {
			c.Status(503)
		}
	})

	h.Notification.RegisterRoutes(group, authMW)

	// Analytics routes — Admin & HRD only
	analyticsGroup := group.Group("/analytics", authMW, middleware.RequireRole(middleware.RoleAdmin, middleware.RoleHRD))
	{
		analyticsGroup.GET("/devices", h.Analytics.GetDeviceAnalytics)
		analyticsGroup.GET("/cs", h.Analytics.GetCSAnalytics)
		analyticsGroup.GET("/response-time", h.Analytics.GetResponseTimeAnalytics)
		analyticsGroup.GET("/campaigns", h.Analytics.GetCampaignAnalytics)
	}

	// Teams routes
	teams := group.Group("/teams", authMW)
	{
		teams.GET("", h.Team.List)
		teams.GET("/:id", h.Team.GetByID)
		
		teamsWrite := middleware.RequireRole(middleware.RoleAdmin, middleware.RoleHRD)
		teams.POST("", teamsWrite, h.Team.Create)
		teams.PUT("/:id", teamsWrite, h.Team.Update)
		teams.DELETE("/:id", teamsWrite, h.Team.Delete)
		teams.POST("/:id/members", teamsWrite, h.Team.AddMember)
		teams.DELETE("/:id/members/:userId", teamsWrite, h.Team.RemoveMember)
	}

	// HRD Notes routes (HRD only)
	hrdNotes := group.Group("/hrd-notes", authMW, middleware.RequireRole(middleware.RoleHRD))
	{
		hrdNotes.GET("", h.Team.ListNotes)
		hrdNotes.POST("", h.Team.CreateNote)
		hrdNotes.DELETE("/:id", h.Team.DeleteNote)
	}

	// Quick Replies routes (Admin & CS only)
	quickReplies := group.Group("/quick-replies", authMW, adminOrCS)
	{
		quickReplies.GET("", h.QuickReply.List)
		quickReplies.GET("/:id", h.QuickReply.GetByID)
		quickReplies.POST("", h.QuickReply.Create)
		quickReplies.PUT("/:id", h.QuickReply.Update)
		quickReplies.DELETE("/:id", h.QuickReply.Delete)
	}

	// Templates routes (Admin, CS, Marketing: CRUD; HRD: Read)
	templates := group.Group("/templates", authMW)
	{
		templates.GET("", h.Template.List)
		templates.GET("/:id", h.Template.GetByID)

		writeMW := middleware.RequireRole("admin", "cs", "marketing")
		templates.POST("", writeMW, h.Template.Create)
		templates.PUT("/:id", writeMW, h.Template.Update)
		templates.DELETE("/:id", writeMW, h.Template.Delete)
	}

	// Campaigns routes (Admin, Marketing & Supervisor)
	campaigns := group.Group("/campaigns", authMW, middleware.RequireRole(middleware.RoleAdmin, middleware.RoleMarketing, middleware.RoleSupervisor))
	{
		campaigns.GET("", h.Campaign.List)
		campaigns.GET("/rotation", h.Campaign.GetRotationStatus)
		campaigns.GET("/:id", h.Campaign.GetByID)
		campaigns.POST("", middleware.RequireRole(middleware.RoleAdmin, middleware.RoleMarketing), h.Campaign.Create)
		campaigns.POST("/:id/submit-approval", middleware.RequireRole(middleware.RoleAdmin, middleware.RoleMarketing), h.Campaign.SubmitApproval)
		campaigns.POST("/:id/approve", middleware.RequireRole(middleware.RoleAdmin, middleware.RoleSupervisor), h.Campaign.Approve)
		campaigns.POST("/:id/reject", middleware.RequireRole(middleware.RoleAdmin, middleware.RoleSupervisor), h.Campaign.Reject)
		campaigns.POST("/:id/start", h.Campaign.Start)
		campaigns.POST("/:id/pause", h.Campaign.Pause)
		campaigns.POST("/:id/resume", h.Campaign.Resume)
		campaigns.DELETE("/:id", middleware.RequireRole(middleware.RoleAdmin, middleware.RoleMarketing), h.Campaign.Delete)
	}

	// Anti-ban monitoring routes (Admin & Marketing only)
	antiban := group.Group("/antiban", authMW, middleware.RequireRole("admin", "marketing"))
	{
		antiban.GET("/overview", h.AntiBan.GetOverview)
		antiban.GET("/devices/:id", h.AntiBan.GetDeviceStatus)
	}

	// Settings routes
	settings := group.Group("/settings", authMW)
	{
		settings.GET("/api-keys", adminOnly, h.Settings.ListAPIKeys)
		settings.POST("/api-keys", adminOnly, h.Settings.CreateAPIKey)
		settings.DELETE("/api-keys/:id", adminOnly, h.Settings.DeleteAPIKey)

		settings.GET("/webhook", adminOnly, h.Settings.GetWebhook)
		settings.PUT("/webhook", adminOnly, h.Settings.UpdateWebhook)
		settings.POST("/webhook/test", adminOnly, h.Settings.TestWebhook)

		settings.GET("/audit-logs", adminOnly, h.Settings.ListAuditLogs)

		// Business Hours & Auto-Reply
		settings.GET("/business-hours", h.Settings.GetBusinessHours)
		settings.PUT("/business-hours", adminOnly, h.Settings.UpdateBusinessHours)
		settings.POST("/business-hours/test", adminOnly, h.Settings.TestBusinessHours)

		// Auto Assignment
		settings.GET("/auto-assignment", h.Settings.GetAutoAssignment)
		settings.PUT("/auto-assignment", adminOnly, h.Settings.UpdateAutoAssignment)
	}

	// Ticket routes — admin + supervisor + cs (full access), hrd (read only)
	ticketReadMW := middleware.RequireRole(middleware.RoleAdmin, middleware.RoleCS, middleware.RoleSupervisor, middleware.RoleHRD)
	ticketWriteMW := middleware.RequireRole(middleware.RoleAdmin, middleware.RoleCS, middleware.RoleSupervisor)
	tickets := group.Group("/tickets", authMW)
	{
		tickets.GET("", ticketReadMW, h.Ticket.List)
		tickets.GET("/stats", ticketReadMW, h.Ticket.GetStats)
		tickets.GET("/:id", ticketReadMW, h.Ticket.GetByID)
		tickets.POST("", ticketWriteMW, h.Ticket.Create)
		tickets.PUT("/:id", ticketWriteMW, h.Ticket.Update)
		tickets.DELETE("/:id", adminOnly, h.Ticket.Delete)
		tickets.POST("/:id/assign", ticketWriteMW, h.Ticket.Assign)
		tickets.POST("/:id/resolve", ticketWriteMW, h.Ticket.Resolve)
		tickets.POST("/:id/close", adminOnly, h.Ticket.Close)
		tickets.POST("/:id/comments", ticketWriteMW, h.Ticket.CreateComment)
		tickets.DELETE("/:id/comments/:comment_id", ticketWriteMW, h.Ticket.DeleteComment)
	}

	// AI routes — Template Generator, Chat Summarizer & Smart Replies (Admin, Supervisor, CS, Marketing)
	aiGeneralMW := middleware.RequireRole(middleware.RoleAdmin, middleware.RoleSupervisor, middleware.RoleCS, middleware.RoleMarketing)
	aiRoutes := group.Group("/ai", authMW)
	{
		aiRoutes.POST("/template/generate", aiGeneralMW, h.AI.GenerateTemplate)
		aiRoutes.POST("/chat/summarize", aiGeneralMW, h.AI.SummarizeChat)
		aiRoutes.POST("/chat/smart-replies", aiGeneralMW, h.AI.GenerateSmartReplies)
		aiRoutes.GET("/quota", h.AI.GetQuota)
	}

	// Admin AI Quota Management (Admin only)
	adminAI := group.Group("/admin/ai", authMW, adminOnly)
	{
		adminAI.GET("/quotas", h.AI.GetAllQuotas)
		adminAI.GET("/quotas/:userId", h.AI.GetQuotaByUserID)
		adminAI.PUT("/quotas/:userId", h.AI.UpdateQuota)
		adminAI.POST("/quotas/:userId/reset", h.AI.ResetQuota)
		adminAI.GET("/quotas/:userId/history", h.AI.GetQuotaHistory)
	}
}
