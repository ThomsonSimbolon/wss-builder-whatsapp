package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/gin-contrib/gzip"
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
	"github.com/wss-builder/backend/internal/worker"
	"github.com/wss-builder/backend/internal/worker/tasks"
	"github.com/wss-builder/backend/pkg/config"
	"github.com/wss-builder/backend/pkg/database"
	"github.com/wss-builder/backend/pkg/logger"
	"github.com/wss-builder/backend/pkg/mail"
	"github.com/wss-builder/backend/pkg/middleware"
	"github.com/wss-builder/backend/pkg/sse"
	"github.com/wss-builder/backend/pkg/validator"
	"github.com/wss-builder/backend/router"
	"go.uber.org/zap"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

func main() {
	// ── 1. Load config ────────────────────────────────────────────────────
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintf(os.Stderr, "config error: %v\n", err)
		os.Exit(1)
	}

	// ── 2. Init logger ───────────────────────────────────────────────────
	logger.Init(cfg.LogLevel)
	defer logger.Sync()
	logger.Info("starting wss-backend", zap.String("env", cfg.App.Env), zap.Int("port", cfg.App.Port))

	// ── 3. Connect MySQL ─────────────────────────────────────────────────
	db, err := database.Connect(&cfg.DB)
	if err != nil {
		logger.Fatal("mysql connection failed", zap.Error(err))
	}

	// AutoMigrate: register all domain models
	if err := database.AutoMigrate(db,
		&team.Team{},
		&team.HRDNote{},
		&user.User{},
		&auth.RefreshToken{},
		&device.Device{},
		&contact.Contact{},
		&customer.Customer{},
		&inbox.Conversation{},
		&inbox.Message{},
		&notification.Notification{},
		&quickreply.QuickReply{},
		&template.MessageTemplate{},
		&campaign.Campaign{},
		&campaign.CampaignRecipient{},
		&settings.APIKey{},
		&settings.WebhookSetting{},
		&settings.AuditLog{},
		&settings.BusinessHourSetting{},
		&settings.AutoAssignmentSetting{},
		&ticket.Ticket{},
		&ticket.TicketComment{},
		&ai.AIQuota{},
		&ai.AIQuotaLog{},
		&ai.AISetting{},
	); err != nil {
		logger.Fatal("auto-migrate failed", zap.Error(err))
	}

	// Seed AI settings
	seedAISettings(db)

	// Seed default users if db is empty
	seedDefaultUsers(db)

	// ── 4. Connect Redis ─────────────────────────────────────────────────
	redisClient, err := database.ConnectRedis(&cfg.Redis)
	if err != nil {
		logger.Fatal("redis connection failed", zap.Error(err))
	}

	// ── 4.1 Init SSE Broker (Real-time live push events) ────────────────
	sse.InitBroker(redisClient)

	// ── 5. Init Asynq client ──────────────────────────────────────────────
	asynqClient := worker.NewAsynqClient(&cfg.Redis)
	defer asynqClient.Close()

	// ── 6. Init domain repositories ──────────────────────────────────────
	authRepo  := auth.NewRepository(db)
	userRepo  := user.NewRepository(db)
	teamRepo  := team.NewRepository(db)
	qrRepo    := quickreply.NewRepository(db)
	tplRepo   := template.NewRepository(db)
	devRepo   := device.NewRepository(db)
	contRepo  := contact.NewRepository(db)
	custRepo  := customer.NewRepository(db)
	inboxRepo := inbox.NewRepository(db)
	notifRepo := notification.NewRepository(db)
	campRepo  := campaign.NewRepository(db)
	settingsRepo := settings.NewRepository(db)

	// ── 7. Init DeviceManager (whatsmeow) ────────────────────────────────
	devManager, err := device.InitManager(cfg.DB.DSN(), devRepo, asynqClient, db)
	if err != nil {
		logger.Fatal("device manager init failed", zap.Error(err))
	}
	// Restore existing device sessions from DB (reconnect on startup)
	go devManager.RestoreAll()
	// Sync warmup levels for all devices based on connection age
	_ = devRepo.UpdateWarmupLevels()

	// ── 8. Init domain services ──────────────────────────────────────────
	var mailClient mail.Mailer
	if strings.ToLower(cfg.MailDriver) == "resend" {
		mailClient = mail.NewResendClient(cfg.Resend.APIKey, cfg.Resend.FromEmail)
		logger.Info("mail: initialized Resend email driver",
			zap.String("from", cfg.Resend.FromEmail),
		)
	} else {
		mailClient = mail.NewSMTPClient(mail.SMTPConfig{
			Host:     cfg.SMTP.Host,
			Port:     cfg.SMTP.Port,
			User:     cfg.SMTP.User,
			Password: cfg.SMTP.Password,
			FromName: cfg.SMTP.FromName,
		})
		logger.Info("mail: initialized SMTP email driver",
			zap.String("host", cfg.SMTP.Host),
			zap.Int("port", cfg.SMTP.Port),
			zap.String("user", cfg.SMTP.User),
		)
	}

	authSvc   := auth.NewService(authRepo, &cfg.JWT, redisClient, mailClient)
	userSvc   := user.NewService(userRepo)
	teamSvc   := team.NewService(teamRepo, userRepo)
	qrSvc     := quickreply.NewService(qrRepo)
	tplSvc    := template.NewService(tplRepo)
	devSvc    := device.NewService(devRepo, devManager, redisClient)
	contSvc   := contact.NewService(contRepo)
	custSvc   := customer.NewService(custRepo)
	inboxSvc  := inbox.NewService(inboxRepo, contSvc, asynqClient)
	contSvc.SetOutboundSender(inboxSvc)
	notifSvc  := notification.NewService(notifRepo)
	campSvc := campaign.NewServiceWithOptions(campRepo, asynqClient, devManager, redisClient, devRepo, devRepo)
	settingsSvc := settings.NewService(settingsRepo)
	inboxSvc.SetSettingsService(settingsSvc)
	inboxSvc.SetUserService(userSvc)

	// Set API Key validation callback for middleware
	middleware.APIKeyValidator = func(key string) (uint, string, error) {
		k, err := settingsSvc.ValidateAPIKey(key)
		if err != nil {
			return 0, "", err
		}
		return k.ID, "admin", nil // Treat authenticated API Keys as Admin actions
	}

	// ── 9. Init Asynq worker server ──────────────────────────────────────
	asynqServer := worker.NewAsynqServer(&cfg.Redis, cfg.Asynq.Concurrency)
	workerMux := worker.NewServeMux(worker.Deps{
		InboxService:        inboxSvc,
		DeviceSender:        devManager,
		StatusUpdater:       inboxRepo,
		DeviceRestarter:     devSvc,
		NotificationCreator: notifSvc,
		CampaignService:     campSvc,
	})

	go func() {
		logger.Info("asynq worker server starting...")
		if err := asynqServer.Run(workerMux); err != nil {
			logger.Error("asynq server stopped", zap.Error(err))
		}
	}()

	// ── 10. Init domain handlers ──────────────────────────────────────────
	analyticsHandler := analytics.NewHandler(analytics.NewService(db))
	antibanHandler := antiban.NewHandler(redisClient, devRepo)
	ticketSvc := ticket.NewService(db)
	ticketHandler := ticket.NewHandler(ticketSvc, userRepo)

	// ── 10.1 Init AI handlers ──────────────────────────────────────────
	aiRepo := ai.NewRepository(db, redisClient)
	aiConfig := ai.LoadConfig()
	aiClient := ai.NewGeminiClient(
		aiConfig.GeminiAPIKey,
		aiConfig.GeminiModel,
		aiConfig.GeminiBaseURL,
	)
	aiService := ai.NewService(aiRepo, aiClient, aiConfig)
	aiService.SetInboxRepo(inboxRepo)
	aiHandler := ai.NewHandler(aiService)

	mediaHandler := media.NewHandler("uploads")

	handlers := &router.Handlers{
		Auth:         auth.NewHandler(authSvc),
		User:         user.NewHandler(userSvc),
		Device:       device.NewHandler(devSvc),
		Contact:      contact.NewHandler(contSvc),
		Customer:     customer.NewHandler(custSvc),
		Inbox:        inbox.NewHandler(inboxSvc),
		Media:        mediaHandler,
		Notification: notification.NewHandler(notifSvc),
		Team:         team.NewHandler(teamSvc),
		QuickReply:   quickreply.NewHandler(qrSvc),
		Template:     template.NewHandler(tplSvc),
		Campaign:     campaign.NewHandler(campSvc),
		Settings:     settings.NewHandler(settingsSvc),
		Analytics:    analyticsHandler,
		AntiBan:      antibanHandler,
		Ticket:       ticketHandler,
		AI:           aiHandler,
		DB:           db,
	}

	// ── 11. Init Gin ──────────────────────────────────────────────────────
	validator.Init()

	if cfg.App.Env == "production" {
		gin.SetMode(gin.ReleaseMode)
	}

	engine := gin.New()
	engine.Use(middleware.Recovery())
	engine.Use(middleware.RequestLogger())
	engine.Use(middleware.CORS())
	engine.Use(gzip.Gzip(gzip.DefaultCompression, gzip.WithExcludedPaths([]string{
		"/api/v1/events/stream",
		"/api/v1/api/events/stream",
	})))

	// Serve static uploads
	engine.Static("/uploads", "./uploads")

	// Health check
	healthHandler := func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "ok",
			"service": cfg.App.Name,
			"env":     cfg.App.Env,
		})
	}
	engine.GET("/health", healthHandler)
	engine.GET("/api/v1/health", healthHandler)
	engine.GET("/api/v1/api/health", healthHandler)

	// Register all domain routes
	router.Register(engine, handlers, cfg.JWT.AccessSecret)

	// ── 12. Enqueue a test task to verify Asynq is wired correctly ────────
	_ = tasks.TypeMessageInbound // ensure tasks package is used

	// ── 13. Start HTTP server with graceful shutdown ───────────────────────
	srv := &http.Server{
		Addr:         fmt.Sprintf(":%d", cfg.App.Port),
		Handler:      engine,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 30 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	go func() {
		logger.Info("http server listening", zap.String("addr", srv.Addr))
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Fatal("http server error", zap.Error(err))
		}
	}()

	// ── 14. Graceful shutdown ─────────────────────────────────────────────
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	logger.Info("shutting down...")

	asynqServer.Shutdown()

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		logger.Error("server forced to shutdown", zap.Error(err))
	}

	logger.Info("server exited")
}

func seedDefaultUsers(db *gorm.DB) {
	adminPasswordHash, _ := bcrypt.GenerateFromPassword([]byte("admin123"), 12)
	csPasswordHash, _ := bcrypt.GenerateFromPassword([]byte("cs123"), 12)
	marketingPasswordHash, _ := bcrypt.GenerateFromPassword([]byte("marketing123"), 12)
	hrdPasswordHash, _ := bcrypt.GenerateFromPassword([]byte("hrd123"), 12)

	users := []user.User{
		{
			Name:         "Default Admin",
			Email:        "admin@example.com",
			PasswordHash: string(adminPasswordHash),
			Role:         user.RoleAdmin,
			IsActive:     true,
		},
		{
			Name:         "Resend Owner Admin",
			Email:        "coderstech4@gmail.com",
			PasswordHash: string(adminPasswordHash),
			Role:         user.RoleAdmin,
			IsActive:     true,
		},
		{
			Name:         "Thomson Simbolon",
			Email:        "simbolonthomson10@gmail.com",
			PasswordHash: string(adminPasswordHash),
			Role:         user.RoleAdmin,
			IsActive:     true,
		},
		{
			Name:         "Default CS Agent",
			Email:        "cs@example.com",
			PasswordHash: string(csPasswordHash),
			Role:         user.RoleCS,
			IsActive:     true,
		},
		{
			Name:         "Default Marketing Agent",
			Email:        "marketing@example.com",
			PasswordHash: string(marketingPasswordHash),
			Role:         user.RoleMarketing,
			IsActive:     true,
		},
		{
			Name:         "Default HRD Agent",
			Email:        "hrd@example.com",
			PasswordHash: string(hrdPasswordHash),
			Role:         user.RoleHRD,
			IsActive:     true,
		},
	}

	for _, u := range users {
		var existing user.User
		if err := db.Where("email = ?", u.Email).First(&existing).Error; err != nil && errors.Is(err, gorm.ErrRecordNotFound) {
			db.Create(&u)
		}
	}
	logger.Info("database: seeded default users (admin, coderstech4, simbolonthomson10, cs, marketing, hrd)")
}

func seedAISettings(db *gorm.DB) {
	settings := []ai.AISetting{
		{SettingKey: "gemini_api_key", SettingValue: ""},
		{SettingKey: "gemini_model", SettingValue: "gemini-2.5-flash"},
		{SettingKey: "gemini_base_url", SettingValue: "https://generativelanguage.googleapis.com/v1beta/openai"},
		{SettingKey: "rate_limit_per_minute", SettingValue: "10"},
		{SettingKey: "default_monthly_quota", SettingValue: "100"},
		{SettingKey: "feature_template_generator", SettingValue: "true"},
		{SettingKey: "feature_smart_reply", SettingValue: "true"},
		{SettingKey: "feature_summarizer", SettingValue: "true"},
		{SettingKey: "feature_contact_intel", SettingValue: "true"},
		{SettingKey: "feature_performance", SettingValue: "true"},
	}

	for _, s := range settings {
		var existing ai.AISetting
		if db.Where("setting_key = ?", s.SettingKey).First(&existing).Error == gorm.ErrRecordNotFound {
			db.Create(&s)
		}
	}
	logger.Info("database: seeded AI settings")
}
