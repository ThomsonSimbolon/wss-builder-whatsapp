package ratelimit

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
)

// TokenBucket implements a per-device rate limiter using Redis for distributed coordination.
// It ensures that messages are sent at a controlled rate to prevent WhatsApp bans.
type TokenBucket struct {
	redis       *redis.Client
	deviceLocks map[uint]*sync.Mutex
	mu          sync.Mutex
}

// NewTokenBucket creates a new TokenBucket rate limiter.
func NewTokenBucket(redisClient *redis.Client) *TokenBucket {
	return &TokenBucket{
		redis:       redisClient,
		deviceLocks: make(map[uint]*sync.Mutex),
	}
}

// GetDeviceLock returns a mutex for the given device ID.
// Used to prevent concurrent sends to the same device.
func (tb *TokenBucket) GetDeviceLock(deviceID uint) *sync.Mutex {
	tb.mu.Lock()
	defer tb.mu.Unlock()

	if _, exists := tb.deviceLocks[deviceID]; !exists {
		tb.deviceLocks[deviceID] = &sync.Mutex{}
	}
	return tb.deviceLocks[deviceID]
}

// WaitForToken blocks until a token is available for the device.
// It uses Redis to track the last send time and enforces the minimum delay.
// This ensures sequential, rate-limited sending per device.
func (tb *TokenBucket) WaitForToken(ctx context.Context, deviceID uint, minDelay time.Duration) error {
	if tb.redis == nil {
		// If Redis is not available, just use in-memory lock
		lock := tb.GetDeviceLock(deviceID)
		lock.Lock()
		defer lock.Unlock()
		return nil
	}

	lock := tb.GetDeviceLock(deviceID)
	lock.Lock()
	defer lock.Unlock()

	// Check Redis for last send time
	key := tb.getLastSendKey(deviceID)
	lastSend, err := tb.redis.Get(ctx, key).Time()
	if err != nil && err != redis.Nil {
		return fmt.Errorf("failed to get last send time: %w", err)
	}

	// Calculate required wait time
	elapsed := time.Since(lastSend)
	waitDuration := minDelay - elapsed

	if waitDuration > 0 {
		// Wait for the required delay
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(waitDuration):
		}
	}

	// Update last send time
	if err := tb.redis.Set(ctx, key, time.Now(), 24*time.Hour).Err(); err != nil {
		return fmt.Errorf("failed to update last send time: %w", err)
	}

	return nil
}

// TryAcquire attempts to acquire a token without blocking.
// Returns true if a token was acquired, false otherwise.
func (tb *TokenBucket) TryAcquire(ctx context.Context, deviceID uint, minDelay time.Duration) (bool, error) {
	if tb.redis == nil {
		return true, nil
	}

	key := tb.getLastSendKey(deviceID)
	lastSend, err := tb.redis.Get(ctx, key).Time()
	if err == redis.Nil {
		// No previous send, allow immediately
		return true, nil
	}
	if err != nil {
		return false, fmt.Errorf("failed to check last send time: %w", err)
	}

	elapsed := time.Since(lastSend)
	return elapsed >= minDelay, nil
}

// GetTimeUntilNextToken returns the duration until the next token is available.
func (tb *TokenBucket) GetTimeUntilNextToken(ctx context.Context, deviceID uint, minDelay time.Duration) (time.Duration, error) {
	if tb.redis == nil {
		return 0, nil
	}

	key := tb.getLastSendKey(deviceID)
	lastSend, err := tb.redis.Get(ctx, key).Time()
	if err == redis.Nil {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("failed to check last send time: %w", err)
	}

	elapsed := time.Since(lastSend)
	if elapsed >= minDelay {
		return 0, nil
	}

	return minDelay - elapsed, nil
}

// getLastSendKey generates the Redis key for tracking last send time.
func (tb *TokenBucket) getLastSendKey(deviceID uint) string {
	return fmt.Sprintf("ratelimit:device:%d:last_send", deviceID)
}
