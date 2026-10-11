package sse

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
)

// ChannelAppEvents is the Redis pub/sub channel name for live app events.
const ChannelAppEvents = "app:events"

// Event defines the standard payload sent via SSE.
type Event struct {
	Type      string      `json:"type"`      // e.g. "message:inbound", "message:outbound", "device:status"
	Timestamp int64       `json:"timestamp"` // Unix timestamp
	Data      interface{} `json:"data"`
}

// Broker manages publishing and streaming SSE events to connected clients.
type Broker struct {
	redis *redis.Client
}

var (
	globalBroker *Broker
	brokerOnce   sync.Once
)

// InitBroker initialises the global SSE broker singleton with Redis.
func InitBroker(rdb *redis.Client) *Broker {
	brokerOnce.Do(func() {
		globalBroker = &Broker{redis: rdb}
	})
	return globalBroker
}

// GetBroker returns the global SSE broker instance.
func GetBroker() *Broker {
	return globalBroker
}

// Publish broadcasts an event to the Redis pub/sub channel.
func (b *Broker) Publish(ctx context.Context, eventType string, data interface{}) {
	if b == nil || b.redis == nil {
		return
	}
	evt := Event{
		Type:      eventType,
		Timestamp: time.Now().Unix(),
		Data:      data,
	}
	bytes, err := json.Marshal(evt)
	if err != nil {
		logger.Warn("sse.broker: failed to marshal event", zap.Error(err))
		return
	}
	if err := b.redis.Publish(ctx, ChannelAppEvents, bytes).Err(); err != nil {
		logger.Warn("sse.broker: failed to publish to redis", zap.Error(err))
	}
}

// PublishGlobal helper to publish without directly referencing broker instance.
func PublishGlobal(eventType string, data interface{}) {
	if globalBroker != nil {
		globalBroker.Publish(context.Background(), eventType, data)
	}
}

// StreamHandler handles HTTP GET /api/v1/events/stream.
func (b *Broker) StreamHandler(c *gin.Context) {
	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")

	if b == nil || b.redis == nil {
		c.String(http.StatusServiceUnavailable, "SSE broker is not initialised")
		return
	}

	pubsub := b.redis.Subscribe(c.Request.Context(), ChannelAppEvents)
	defer pubsub.Close()

	ch := pubsub.Channel()

	// Initial greeting to confirm active stream
	c.Writer.WriteString("event: ping\ndata: connected\n\n")
	c.Writer.Flush()

	ticker := time.NewTicker(25 * time.Second) // Keep-alive heartbeat
	defer ticker.Stop()

	for {
		select {
		case <-c.Request.Context().Done():
			return
		case <-ticker.C:
			c.Writer.WriteString("event: ping\ndata: heartbeat\n\n")
			c.Writer.Flush()
		case msg, ok := <-ch:
			if !ok {
				return
			}
			c.Writer.WriteString(fmt.Sprintf("event: message\ndata: %s\n\n", msg.Payload))
			c.Writer.Flush()
		}
	}
}
