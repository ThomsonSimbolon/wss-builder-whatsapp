package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strconv"
	"time"

	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

// Repository handles data access for AI features
type Repository struct {
	db    *gorm.DB
	redis *redis.Client
}

// NewRepository creates a new AI repository
func NewRepository(db *gorm.DB, redis *redis.Client) *Repository {
	return &Repository{
		db:    db,
		redis: redis,
	}
}

// ============================================
// User Quota Operations
// ============================================

// GetUserQuota gets or creates a quota record for a user
func (r *Repository) GetUserQuota(ctx context.Context, userID uint) (*AIQuota, error) {
	// Try cache first
	cacheKey := fmt.Sprintf("ai:quota:user:%d", userID)
	cached, err := r.redis.Get(ctx, cacheKey).Result()
	if err == nil {
		// Parse cached quota with proper error handling
		parts, parseErr := parseCachedQuota(cached)
		if parseErr != nil {
			log.Printf("[WARN] Failed to parse cached quota for user %d: %v. Cache value: %q", userID, parseErr, cached)
		} else if len(parts) >= 4 {
			limit, err := strconv.Atoi(parts[0])
			if err != nil {
				log.Printf("[WARN] Failed to parse limit from cache for user %d: %v", userID, err)
			} else {
				used, err := strconv.Atoi(parts[1])
				if err != nil {
					log.Printf("[WARN] Failed to parse used from cache for user %d: %v", userID, err)
				} else {
					enabled, err := strconv.ParseBool(parts[2])
					if err != nil {
						log.Printf("[WARN] Failed to parse enabled from cache for user %d: %v", userID, err)
					} else {
						resetAt, err := time.Parse(time.RFC3339, parts[3])
						if err != nil {
							log.Printf("[WARN] Failed to parse resetAt from cache for user %d: %v", userID, err)
						} else {
							return &AIQuota{
								UserID:       userID,
								MonthlyLimit: limit,
								MonthlyUsed:  used,
								IsEnabled:    enabled,
								ResetAt:      resetAt,
							}, nil
						}
					}
				}
			}
		}
		// If we got here, cache parsing failed - fall through to DB
	}

	// Get from database
	var quota AIQuota
	err = r.db.WithContext(ctx).Where("user_id = ?", userID).First(&quota).Error
	if err == gorm.ErrRecordNotFound {
		// Create new quota with defaults
		quota = AIQuota{
			UserID:       userID,
			MonthlyLimit: 100,
			MonthlyUsed:  0,
			ResetAt:      GetNextMonthReset(),
			IsEnabled:    true,
		}
		if err := r.db.WithContext(ctx).Create(&quota).Error; err != nil {
			return nil, err
		}
	} else if err != nil {
		return nil, err
	}

	// Cache the result
	cacheValue := fmt.Sprintf("%d:%d:%t:%s",
		quota.MonthlyLimit, quota.MonthlyUsed, quota.IsEnabled, quota.ResetAt.Format(time.RFC3339))
	r.redis.Set(ctx, cacheKey, cacheValue, 5*time.Minute)

	return &quota, nil
}

// IncrementUsage increments the usage count for a user
func (r *Repository) IncrementUsage(ctx context.Context, userID uint, feature string) error {
	// Check if reset is due first
	quota, err := r.GetUserQuota(ctx, userID)
	if err != nil {
		return err
	}

	if quota.IsResetDue() {
		if err := r.ResetQuota(ctx, userID); err != nil {
			return err
		}
		quota, _ = r.GetUserQuota(ctx, userID)
	}

	// Increment usage in a single statement so concurrent requests cannot exceed the limit
	res := r.db.WithContext(ctx).Model(&AIQuota{}).
		Where("user_id = ? AND monthly_used < monthly_limit", userID).
		UpdateColumns(map[string]interface{}{
			"monthly_used": gorm.Expr("monthly_used + 1"),
			"updated_at":   time.Now(),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrQuotaExceeded
	}

	// Invalidate cache
	cacheKey := fmt.Sprintf("ai:quota:user:%d", userID)
	r.redis.Del(ctx, cacheKey)

	return nil
}

// ResetQuota resets a user's quota to zero
func (r *Repository) ResetQuota(ctx context.Context, userID uint) error {
	nextReset := GetNextMonthReset()
	err := r.db.WithContext(ctx).Model(&AIQuota{}).Where("user_id = ?", userID).
		Updates(map[string]interface{}{
			"monthly_used": 0,
			"reset_at":     nextReset,
			"updated_at":   time.Now(),
		}).Error
	if err != nil {
		return err
	}

	// Invalidate cache
	cacheKey := fmt.Sprintf("ai:quota:user:%d", userID)
	r.redis.Del(ctx, cacheKey)

	return nil
}

// UpdateQuota updates a user's quota settings
func (r *Repository) UpdateQuota(ctx context.Context, userID uint, monthlyLimit int, isEnabled bool) error {
	updates := map[string]interface{}{
		"updated_at": time.Now(),
	}
	if monthlyLimit > 0 {
		updates["monthly_limit"] = monthlyLimit
	}
	updates["is_enabled"] = isEnabled

	err := r.db.WithContext(ctx).Model(&AIQuota{}).Where("user_id = ?", userID).
		Updates(updates).Error
	if err != nil {
		return err
	}

	// Invalidate cache
	cacheKey := fmt.Sprintf("ai:quota:user:%d", userID)
	r.redis.Del(ctx, cacheKey)

	return nil
}

// GetAllQuotas gets all user quotas for admin view
func (r *Repository) GetAllQuotas(ctx context.Context, page, limit int, search string) ([]AdminQuotaInfo, int64, error) {
	var results []AdminQuotaInfo
	var total int64

	// Build base query using raw SQL for complex joins
	baseQuery := `SELECT
		u.id as user_id,
		u.name as user_name,
		u.email,
		u.role,
		COALESCE(aq.monthly_limit, 100) as monthly_limit,
		COALESCE(aq.monthly_used, 0) as monthly_used,
		COALESCE(aq.monthly_limit, 100) - COALESCE(aq.monthly_used, 0) as monthly_remaining,
		COALESCE(aq.is_enabled, true) as is_enabled
	FROM users u
	LEFT JOIN ai_quotas aq ON u.id = aq.user_id`

	// Count query
	countQuery := `SELECT COUNT(*) FROM users u LEFT JOIN ai_quotas aq ON u.id = aq.user_id`

	// Apply search filter
	if search != "" {
		whereClause := " WHERE u.name LIKE ? OR u.email LIKE ?"
		searchPattern := "%" + search + "%"
		baseQuery += whereClause
		countQuery += whereClause
		if err := r.db.WithContext(ctx).Raw(countQuery, searchPattern, searchPattern).Scan(&total).Error; err != nil {
			return nil, 0, err
		}
		baseQuery += " ORDER BY u.name ASC LIMIT ? OFFSET ?"
		if err := r.db.WithContext(ctx).Raw(baseQuery, searchPattern, searchPattern, limit, (page-1)*limit).Scan(&results).Error; err != nil {
			return nil, 0, err
		}
	} else {
		if err := r.db.WithContext(ctx).Raw(countQuery).Scan(&total).Error; err != nil {
			return nil, 0, err
		}
		baseQuery += " ORDER BY u.name ASC LIMIT ? OFFSET ?"
		if err := r.db.WithContext(ctx).Raw(baseQuery, limit, (page-1)*limit).Scan(&results).Error; err != nil {
			return nil, 0, err
		}
	}

	return results, total, nil
}

// GetUserQuotaHistory gets the quota usage history for a user
func (r *Repository) GetUserQuotaHistory(ctx context.Context, userID uint, page, limit int, startDate, endDate string) ([]QuotaHistoryItem, int64, error) {
	var results []QuotaHistoryItem
	var total int64

	query := r.db.WithContext(ctx).Model(&AIQuotaLog{}).Where("user_id = ?", userID)

	// Apply date filters
	if startDate != "" {
		query = query.Where("created_at >= ?", startDate)
	}
	if endDate != "" {
		query = query.Where("created_at <= ?", endDate)
	}

	// Count total
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	// Apply pagination
	offset := (page - 1) * limit
	if err := query.Select("id, feature, action, tokens_used, success, error_code, created_at").
		Offset(offset).Limit(limit).Order("created_at DESC").Scan(&results).Error; err != nil {
		return nil, 0, err
	}

	return results, total, nil
}

// LogUsage creates a log entry for AI usage. The detail is wrapped into a JSON
// document because metadata is stored in a JSON column, which rejects raw text.
func (r *Repository) LogUsage(ctx context.Context, userID uint, feature, action string, tokensUsed int, success bool, errorCode, detail string) error {
	entry := AIQuotaLog{
		UserID:     userID,
		Feature:    feature,
		Action:     action,
		TokensUsed: tokensUsed,
		Success:    success,
		ErrorCode:  errorCode,
		Metadata:   buildLogMetadata(detail),
	}
	if err := r.db.WithContext(ctx).Create(&entry).Error; err != nil {
		log.Printf("[WARN] Failed to log AI usage for user %d (%s/%s): %v", userID, feature, action, err)
		return err
	}
	return nil
}

// buildLogMetadata encodes the detail as JSON, returning nil when there is nothing to store.
func buildLogMetadata(detail string) *string {
	if detail == "" {
		return nil
	}
	encoded, err := json.Marshal(map[string]string{"detail": detail})
	if err != nil {
		return nil
	}
	value := string(encoded)
	return &value
}

// ============================================
// Rate Limiting Operations
// ============================================

// Lua script for atomic check-and-increment rate limiting
// Returns: [allowed (0/1), remaining, ttl_seconds]
const rateLimitScript = `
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

// rateLimitWindow is the length of one rate limit bucket.
const rateLimitWindow = time.Minute

// rateLimitKey builds the counter key for a user within a given window bucket.
func rateLimitKey(userID uint, window int64) string {
	return fmt.Sprintf("ai:ratelimit:user:%d:window:%d", userID, window)
}

// CheckAndIncrementRateLimit atomically checks and increments rate limit.
// It returns the window bucket that was incremented so the caller can roll back
// that exact counter even if the request spans a window boundary.
func (r *Repository) CheckAndIncrementRateLimit(ctx context.Context, userID uint, limit int) (bool, int, int64, int64, error) {
	window := windowBucket(time.Now(), rateLimitWindow)

	currentKey := rateLimitKey(userID, window)
	prevKey := rateLimitKey(userID, window-1)

	// Execute atomic Lua script
	result, err := r.redis.Eval(ctx, rateLimitScript,
		[]string{currentKey, prevKey},
		limit, int(rateLimitWindow.Seconds()),
	).Result()

	if err != nil {
		return false, 0, 0, window, fmt.Errorf("failed to execute rate limit: %w", err)
	}

	// Parse result: [allowed (0/1), remaining, ttl_seconds]
	arr, ok := result.([]interface{})
	if !ok || len(arr) < 3 {
		return false, 0, 0, window, fmt.Errorf("invalid rate limit script result")
	}

	allowed := arr[0].(int64) == 1
	remaining := int(arr[1].(int64))
	ttl := arr[2].(int64)

	return allowed, remaining, ttl, window, nil
}

// PeekRateLimit reports the current rate limit status without consuming budget.
func (r *Repository) PeekRateLimit(ctx context.Context, userID uint, limit int) (bool, int, int64, error) {
	window := windowBucket(time.Now(), rateLimitWindow)
	currentKey := rateLimitKey(userID, window)

	pipe := r.redis.Pipeline()
	currentCmd := pipe.Get(ctx, currentKey)
	prevCmd := pipe.Get(ctx, rateLimitKey(userID, window-1))
	ttlCmd := pipe.TTL(ctx, currentKey)
	_, _ = pipe.Exec(ctx)

	currentCount, _ := currentCmd.Int()
	prevCount, _ := prevCmd.Int()

	remaining := limit - currentCount - prevCount
	if remaining < 0 {
		remaining = 0
	}

	ttl := int64(rateLimitWindow.Seconds())
	if d, err := ttlCmd.Result(); err == nil && d > 0 {
		ttl = int64(d.Seconds())
	}

	return remaining > 0, remaining, ttl, nil
}

// RollbackRateLimit decrements the counter of a specific window bucket,
// undoing an increment whose request ultimately failed.
func (r *Repository) RollbackRateLimit(ctx context.Context, userID uint, window int64) error {
	key := rateLimitKey(userID, window)

	// Only decrement when the counter still exists, otherwise DECR would create
	// a negative key without any TTL.
	exists, err := r.redis.Exists(ctx, key).Result()
	if err != nil || exists == 0 {
		return err
	}

	return r.redis.Decr(ctx, key).Err()
}

// ============================================
// Database Migration
// ============================================

// Migrate runs database migrations for AI tables
func (r *Repository) Migrate() error {
	return r.db.AutoMigrate(&AIQuota{}, &AIQuotaLog{}, &AISetting{})
}

// ============================================
// Helper Functions
// ============================================

func parseCachedQuota(cached string) ([]string, error) {
	if cached == "" {
		return nil, fmt.Errorf("empty cache value")
	}

	// Simple split by colon
	var parts []string
	start := 0
	colonCount := 0
	for i := 0; i < len(cached); i++ {
		if cached[i] == ':' {
			parts = append(parts, cached[start:i])
			start = i + 1
			colonCount++
		}
	}
	parts = append(parts, cached[start:])

	// Validate we have at least 4 parts
	if colonCount < 3 || len(parts) < 4 {
		return nil, fmt.Errorf("invalid cache format: expected 4 parts, got %d (colons: %d)", len(parts), colonCount)
	}

	return parts, nil
}
