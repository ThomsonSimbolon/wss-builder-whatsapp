package database

import (
	"context"
	"fmt"

	"github.com/redis/go-redis/v9"
	"github.com/wss-builder/backend/pkg/config"
	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
)

// Redis is the global go-redis client.
var Redis *redis.Client

// ConnectRedis initialises and pings the Redis connection.
func ConnectRedis(cfg *config.RedisConfig) (*redis.Client, error) {
	client := redis.NewClient(&redis.Options{
		Addr:     fmt.Sprintf("%s:%d", cfg.Host, cfg.Port),
		Password: cfg.Password,
		DB:       cfg.DB,
	})

	ctx := context.Background()
	if _, err := client.Ping(ctx).Result(); err != nil {
		return nil, fmt.Errorf("redis: failed to connect: %w", err)
	}

	logger.Info("redis: connected", zap.String("addr", fmt.Sprintf("%s:%d", cfg.Host, cfg.Port)))
	Redis = client
	return client, nil
}
