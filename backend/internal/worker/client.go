package worker

import (
	"fmt"

	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/pkg/config"
)

// NewAsynqClient creates an Asynq client backed by Redis.
// The client is used by producers (services, event handlers) to enqueue tasks.
func NewAsynqClient(cfg *config.RedisConfig) *asynq.Client {
	return asynq.NewClient(asynq.RedisClientOpt{
		Addr:     fmt.Sprintf("%s:%d", cfg.Host, cfg.Port),
		Password: cfg.Password,
		DB:       cfg.DB,
	})
}

// NewAsynqServer creates an Asynq server backed by Redis.
// The server is used by consumers (workers) to process enqueued tasks.
func NewAsynqServer(cfg *config.RedisConfig, concurrency int) *asynq.Server {
	return asynq.NewServer(
		asynq.RedisClientOpt{
			Addr:     fmt.Sprintf("%s:%d", cfg.Host, cfg.Port),
			Password: cfg.Password,
			DB:       cfg.DB,
		},
		asynq.Config{
			Concurrency: concurrency,
			Queues: map[string]int{
				"critical": 6, // device reconnect, high-priority
				"default":  3, // inbound/outbound messages
				"low":      1, // notifications, maintenance
			},
		},
	)
}
