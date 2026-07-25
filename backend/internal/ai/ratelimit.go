package ai

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
)

// windowBucket returns the fixed-window bucket index for now, so all requests
// inside the same window share one counter key.
func windowBucket(now time.Time, window time.Duration) int64 {
	seconds := int64(window.Seconds())
	if seconds <= 0 {
		seconds = 1
	}
	return now.Unix() / seconds
}

// Lua script for atomic check-and-increment
// Returns: [allowed (0/1), remaining, reset_in_seconds]
const checkAndIncrementScript = `
local current_key = KEYS[1]
local prev_key = KEYS[2]
local limit = tonumber(ARGV[1])
local window_seconds = tonumber(ARGV[2])

-- Get counts
local current_count = tonumber(redis.call('GET', current_key) or '0')
local prev_count = tonumber(redis.call('GET', prev_key) or '0')
local total_count = current_count + prev_count

-- Check if exceeded
if total_count >= limit then
	local ttl = redis.call('TTL', current_key)
	if ttl < 0 then ttl = window_seconds end
	return {0, 0, ttl}
end

-- Increment and set expiry atomically
local new_count = redis.call('INCR', current_key)
if new_count == 1 then
	redis.call('EXPIRE', current_key, window_seconds)
end

return {1, limit - new_count - prev_count, window_seconds}
`

// RateLimiter handles rate limiting for AI features
type RateLimiter struct {
	redis      *redis.Client
	scriptSHA  string
}

// NewRateLimiter creates a new rate limiter
func NewRateLimiter(redis *redis.Client) (*RateLimiter, error) {
	// Load the Lua script into Redis
	scriptSHA, err := redis.ScriptLoad(context.Background(), checkAndIncrementScript).Result()
	if err != nil {
		return nil, fmt.Errorf("failed to load rate limit script: %w", err)
	}

	return &RateLimiter{
		redis:     redis,
		scriptSHA: scriptSHA,
	}, nil
}

// Check checks if the request is allowed and returns remaining count
func (rl *RateLimiter) Check(ctx context.Context, key string, limit int, window time.Duration) (bool, int, time.Duration, error) {
	now := time.Now()
	currentWindow := windowBucket(now, window)

	// Keys for current and previous windows (sliding window)
	currentKey := fmt.Sprintf("ratelimit:%s:%d", key, currentWindow)
	prevKey := fmt.Sprintf("ratelimit:%s:%d", key, currentWindow-1)

	// Get counts
	pipe := rl.redis.Pipeline()
	currentCmd := pipe.Get(ctx, currentKey)
	prevCmd := pipe.Get(ctx, prevKey)
	_, _ = pipe.Exec(ctx)

	currentCount, _ := currentCmd.Int()
	prevCount, _ := prevCmd.Int()

	// Sliding window calculation
	totalCount := currentCount + prevCount
	remaining := limit - totalCount
	if remaining < 0 {
		remaining = 0
	}

	// Check if exceeded
	if totalCount >= limit {
		// Calculate time until window resets
		windowEnd := now.Add(window - time.Duration(now.Second())*time.Second - time.Duration(now.Nanosecond())*time.Nanosecond)
		resetIn := windowEnd.Sub(now)
		if resetIn < 0 {
			resetIn = window
		}
		return false, remaining, resetIn, nil
	}

	return true, remaining, window, nil
}

// Increment increments the counter for a key
func (rl *RateLimiter) Increment(ctx context.Context, key string, window time.Duration) error {
	now := time.Now()
	currentWindow := windowBucket(now, window)
	redisKey := fmt.Sprintf("ratelimit:%s:%d", key, currentWindow)

	pipe := rl.redis.Pipeline()
	pipe.Incr(ctx, redisKey)
	pipe.Expire(ctx, redisKey, window)
	_, err := pipe.Exec(ctx)

	return err
}

// CheckAndIncrement atomically checks and increments the counter using Lua script
func (rl *RateLimiter) CheckAndIncrement(ctx context.Context, key string, limit int, window time.Duration) (bool, int, time.Duration, error) {
	now := time.Now()
	currentWindow := windowBucket(now, window)

	currentKey := fmt.Sprintf("ratelimit:%s:%d", key, currentWindow)
	prevKey := fmt.Sprintf("ratelimit:%s:%d", key, currentWindow-1)
	windowSeconds := int(window.Seconds())

	// Execute atomic Lua script
	result, err := rl.redis.EvalSha(ctx, rl.scriptSHA,
		[]string{currentKey, prevKey},
		limit, windowSeconds,
	).Result()

	if err != nil {
		// If script not found, try to reload and retry once
		if strings.Contains(err.Error(), "NOSCRIPT") {
			scriptSHA, reloadErr := rl.redis.ScriptLoad(ctx, checkAndIncrementScript).Result()
			if reloadErr != nil {
				return false, 0, 0, fmt.Errorf("failed to reload script: %w", reloadErr)
			}
			rl.scriptSHA = scriptSHA

			result, err = rl.redis.EvalSha(ctx, rl.scriptSHA,
				[]string{currentKey, prevKey},
				limit, windowSeconds,
			).Result()
			if err != nil {
				return false, 0, 0, fmt.Errorf("failed to execute rate limit script: %w", err)
			}
		} else {
			return false, 0, 0, fmt.Errorf("failed to execute rate limit script: %w", err)
		}
	}

	// Parse result: [allowed (0/1), remaining, reset_in_seconds]
	arr, ok := result.([]interface{})
	if !ok || len(arr) < 3 {
		return false, 0, 0, fmt.Errorf("invalid script result format")
	}

	allowed := arr[0].(int64) == 1
	remaining := int(arr[1].(int64))
	resetInSeconds := time.Duration(arr[2].(int64)) * time.Second

	return allowed, remaining, resetInSeconds, nil
}

// GetUsage gets the current usage for a key
func (rl *RateLimiter) GetUsage(ctx context.Context, key string, window time.Duration) (int, error) {
	now := time.Now()
	currentWindow := windowBucket(now, window)

	currentKey := fmt.Sprintf("ratelimit:%s:%d", key, currentWindow)
	prevKey := fmt.Sprintf("ratelimit:%s:%d", key, currentWindow-1)

	pipe := rl.redis.Pipeline()
	currentCmd := pipe.Get(ctx, currentKey)
	prevCmd := pipe.Get(ctx, prevKey)
	_, _ = pipe.Exec(ctx)

	currentCount, _ := currentCmd.Int()
	prevCount, _ := prevCmd.Int()

	return currentCount + prevCount, nil
}

// Reset resets the counter for a key
func (rl *RateLimiter) Reset(ctx context.Context, key string, window time.Duration) error {
	currentWindow := windowBucket(time.Now(), window)

	// Delete both buckets the sliding window reads from
	return rl.redis.Del(ctx,
		fmt.Sprintf("ratelimit:%s:%d", key, currentWindow),
		fmt.Sprintf("ratelimit:%s:%d", key, currentWindow-1),
	).Err()
}
