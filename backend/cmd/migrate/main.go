// cmd/migrate/main.go — one-shot migration runner
// Usage: go run ./cmd/migrate
package main

import (
	"fmt"
	"log"

	"github.com/wss-builder/backend/internal/auth"
	"github.com/wss-builder/backend/internal/campaign"
	"github.com/wss-builder/backend/internal/contact"
	"github.com/wss-builder/backend/internal/customer"
	"github.com/wss-builder/backend/internal/device"
	"github.com/wss-builder/backend/internal/inbox"
	"github.com/wss-builder/backend/internal/notification"
	"github.com/wss-builder/backend/internal/quickreply"
	"github.com/wss-builder/backend/internal/settings"
	"github.com/wss-builder/backend/internal/team"
	"github.com/wss-builder/backend/internal/template"
	"github.com/wss-builder/backend/internal/user"
	"github.com/wss-builder/backend/pkg/config"
	"github.com/wss-builder/backend/pkg/database"
	"github.com/wss-builder/backend/pkg/logger"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config load: %v", err)
	}

	logger.Init(cfg.LogLevel)
	defer logger.Sync()

	db, err := database.Connect(&cfg.DB)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}

	if err := database.AutoMigrate(db,
		&team.Team{},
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
	); err != nil {
		log.Fatalf("auto-migrate: %v", err)
	}

	fmt.Println("✅ AutoMigrate complete — all tables are up to date.")
}
