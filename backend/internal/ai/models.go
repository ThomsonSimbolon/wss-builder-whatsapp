package ai

import (
	"time"

	"gorm.io/gorm"
)

// AIQuota represents the AI quota settings for a user
type AIQuota struct {
	gorm.Model

	UserID       uint       `gorm:"uniqueIndex;not null"`
	MonthlyLimit int        `gorm:"not null;default:100"`
	MonthlyUsed  int        `gorm:"not null;default:0"`
	ResetAt      time.Time  `gorm:"type:datetime;not null"`
	IsEnabled    bool       `gorm:"not null;default:true"`
}

// TableName returns the table name for AIQuota
func (AIQuota) TableName() string {
	return "ai_quotas"
}

// BeforeCreate sets default values before creating a new AIQuota
func (q *AIQuota) BeforeCreate(tx *gorm.DB) error {
	if q.MonthlyLimit == 0 {
		q.MonthlyLimit = 100
	}
	if q.ResetAt.IsZero() {
		q.ResetAt = GetNextMonthReset()
	}
	return nil
}

// Remaining returns the remaining quota for this month
func (q *AIQuota) Remaining() int {
	return q.MonthlyLimit - q.MonthlyUsed
}

// IsExhausted checks if the quota is exhausted
func (q *AIQuota) IsExhausted() bool {
	return q.MonthlyUsed >= q.MonthlyLimit
}

// IsResetDue checks if quota should be reset
func (q *AIQuota) IsResetDue() bool {
	return time.Now().After(q.ResetAt) || time.Now().Equal(q.ResetAt)
}

// AIQuotaLog represents a log entry for AI quota usage
type AIQuotaLog struct {
	gorm.Model

	UserID      uint   `gorm:"index;not null"`
	Feature     string `gorm:"size:50;not null"` // template_generator, smart_reply, summarizer, etc.
	Action      string `gorm:"size:50;not null"` // generate, suggest, summarize, etc.
	TokensUsed  int    `gorm:"default:0"`
	Success     bool   `gorm:"not null;default:true"`
	ErrorCode   string `gorm:"size:50"`
	ErrorDetail string  `gorm:"type:text"`
	Metadata    *string `gorm:"type:json"` // JSON document, NULL when there is no context
}

// TableName returns the table name for AIQuotaLog
func (AIQuotaLog) TableName() string {
	return "ai_quota_logs"
}

// AISetting represents a configuration setting for AI features
type AISetting struct {
	gorm.Model

	SettingKey   string `gorm:"uniqueIndex;size:100;not null"`
	SettingValue string `gorm:"type:text;not null"`
}

// TableName returns the table name for AISetting
func (AISetting) TableName() string {
	return "ai_settings"
}

// ============================================
// Template Generator Request/Response Models
// ============================================

// GenerateTemplateRequest represents the request to generate a template
type GenerateTemplateRequest struct {
	Purpose    string   `json:"purpose" binding:"required,min=5,max=500"`
	Category   string   `json:"category"`  // Optional: marketing, notification, customer_service, hrd
	Tone       string   `json:"tone"`      // Optional: formal, casual, friendly
	Length     string   `json:"length"`    // Optional: short, medium, long
	Variables  []string `json:"variables"`  // Optional: list of variable names
}

// GenerateTemplateResponse represents the response from template generation
type GenerateTemplateResponse struct {
	ID              string                   `json:"id"`
	Content         string                  `json:"content"`
	Variables       []VariableInfo           `json:"variables"`
	Category        string                  `json:"category"`
	QuotaRemaining  int                     `json:"quota_remaining"`
	CreatedAt       string                  `json:"created_at"`
}

// VariableInfo represents a detected variable in the template
type VariableInfo struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Example     string `json:"example"`
}

// QuotaResponse represents the quota status response
type QuotaResponse struct {
	MonthlyLimit   int           `json:"monthly_limit"`
	MonthlyUsed    int           `json:"monthly_used"`
	MonthlyRemaining int         `json:"monthly_remaining"`
	ResetAt        string       `json:"reset_at"`
	IsResetDue     bool         `json:"is_reset_due"`
	RateLimit      *RateLimitInfo `json:"rate_limit,omitempty"`
}

// RateLimitInfo represents rate limit status
type RateLimitInfo struct {
	LimitPerMinute     int    `json:"limit_per_minute"`
	RemainingThisMinute int    `json:"remaining_this_minute"`
	ResetsAt           string `json:"resets_at"`
}

// AdminQuotaListResponse represents the admin quota list response
type AdminQuotaListResponse struct {
	Quotas     []AdminQuotaInfo `json:"quotas"`
	Pagination *PaginationInfo  `json:"pagination"`
}

// AdminQuotaInfo represents quota info for admin view
type AdminQuotaInfo struct {
	UserID         uint   `json:"user_id"`
	UserName       string `json:"user_name"`
	Email          string `json:"email"`
	Role           string `json:"role"`
	MonthlyLimit   int    `json:"monthly_limit"`
	MonthlyUsed    int    `json:"monthly_used"`
	MonthlyRemaining int   `json:"monthly_remaining"`
	IsEnabled      bool   `json:"is_enabled"`
}

// PaginationInfo represents pagination metadata
type PaginationInfo struct {
	Page  int `json:"page"`
	Limit int `json:"limit"`
	Total int `json:"total"`
}

// ResetQuotaRequest represents the request to reset a user's quota
type ResetQuotaRequest struct {
	UserID uint `json:"user_id" binding:"required"`
}

// UpdateQuotaRequest represents the request to update a user's quota
type UpdateQuotaRequest struct {
	MonthlyLimit *int `json:"monthly_limit,omitempty"`
	IsEnabled    *bool `json:"is_enabled,omitempty"`
}

// QuotaHistoryResponse represents the quota usage history response
type QuotaHistoryResponse struct {
	History    []QuotaHistoryItem `json:"history"`
	Pagination *PaginationInfo    `json:"pagination"`
}

// QuotaHistoryItem represents a single quota usage entry
type QuotaHistoryItem struct {
	ID         uint   `json:"id"`
	Feature    string `json:"feature"`
	Action     string `json:"action"`
	TokensUsed int    `json:"tokens_used"`
	Success    bool   `json:"success"`
	ErrorCode  string `json:"error_code,omitempty"`
	CreatedAt  string `json:"created_at"`
}

// Feature constants
const (
	FeatureTemplateGenerator = "template_generator"
	FeatureSmartReply        = "smart_reply"
	FeatureSummarizer       = "summarizer"
	FeatureContactIntel     = "contact_intel"
	FeaturePerformance      = "performance"
)

// Action constants
const (
	ActionGenerate  = "generate"
	ActionSuggest   = "suggest"
	ActionSummarize = "summarize"
	ActionAnalyze   = "analyze"
	ActionInsight   = "insight"
)

// Category constants for template generator
const (
	CategoryMarketing       = "marketing"
	CategoryNotification   = "notification"
	CategoryCustomerService = "customer_service"
	CategoryHRD            = "hrd"
)

// Tone constants
const (
	ToneFormal   = "formal"
	ToneCasual   = "casual"
	ToneFriendly = "friendly"
)

// Length constants
const (
	LengthShort  = "short"
	LengthMedium = "medium"
	LengthLong   = "long"
)

// ValidCategories returns valid category values
func ValidCategories() []string {
	return []string{CategoryMarketing, CategoryNotification, CategoryCustomerService, CategoryHRD}
}

// ValidTones returns valid tone values
func ValidTones() []string {
	return []string{ToneFormal, ToneCasual, ToneFriendly}
}

// ValidLengths returns valid length values
func ValidLengths() []string {
	return []string{LengthShort, LengthMedium, LengthLong}
}

// IsValidCategory checks if a category is valid
func IsValidCategory(cat string) bool {
	for _, c := range ValidCategories() {
		if c == cat {
			return true
		}
	}
	return false
}

// IsValidTone checks if a tone is valid
func IsValidTone(tone string) bool {
	for _, t := range ValidTones() {
		if t == tone {
			return true
		}
	}
	return false
}

// IsValidLength checks if a length is valid
func IsValidLength(length string) bool {
	for _, l := range ValidLengths() {
		if l == length {
			return true
		}
	}
	return false
}

// ============================================
// Chat Summarizer Request/Response Models
// ============================================

type ChatMessageInput struct {
	Sender string `json:"sender"` // "customer", "agent", "system"
	Text   string `json:"text"`
	Time   string `json:"time,omitempty"`
}

type ChatSummarizeRequest struct {
	ConversationID uint               `json:"conversationId"`
	Messages       []ChatMessageInput `json:"messages,omitempty"`
	Language       string             `json:"language,omitempty"` // "id" or "en"
}

type ChatSummarizeResponse struct {
	CustomerIntent string   `json:"customer_intent"`
	ContextSummary string   `json:"context_summary"`
	ActionPoints   []string `json:"action_points"`
	KeyTopics      []string `json:"key_topics"`
	Sentiment      string   `json:"sentiment"` // "positive", "neutral", "negative", "urgent"
	QuotaRemaining int      `json:"quota_remaining"`
}

// ============================================
// Smart Reply Suggestions Request/Response Models
// ============================================

type SmartReplyRequest struct {
	ConversationID uint               `json:"conversationId"`
	Messages       []ChatMessageInput `json:"messages,omitempty"`
	Tone           string             `json:"tone,omitempty"` // "friendly", "formal", "concise"
	Language       string             `json:"language,omitempty"`
}

type SmartReplySuggestion struct {
	Label string `json:"label"` // Short title e.g. "Konfirmasi Pembayaran"
	Text  string `json:"text"`  // Full ready-to-send text
	Tone  string `json:"tone"`
}

type SmartReplyResponse struct {
	Suggestions    []SmartReplySuggestion `json:"suggestions"`
	QuotaRemaining int                    `json:"quota_remaining"`
}
