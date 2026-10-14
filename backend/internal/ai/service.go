package ai

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/wss-builder/backend/internal/inbox"
)

// InboxMessageProvider represents the subset of inbox repository needed to fetch chat history.
type InboxMessageProvider interface {
	GetRecentMessages(conversationID uint, limit int) ([]inbox.Message, error)
}

// Service handles business logic for AI features
type Service struct {
	repo      *Repository
	client    *GeminiClient
	config    *Config
	inboxRepo InboxMessageProvider
}

// NewService creates a new AI service
func NewService(repo *Repository, client *GeminiClient, config *Config) *Service {
	return &Service{
		repo:   repo,
		client: client,
		config: config,
	}
}

// SetInboxRepo wires the inbox repository into AI service for chat summarization & smart replies.
func (s *Service) SetInboxRepo(inboxRepo InboxMessageProvider) {
	s.inboxRepo = inboxRepo
}

// ============================================
// Template Generator
// ============================================

// GenerateTemplate generates a message template using AI
func (s *Service) GenerateTemplate(ctx context.Context, userID uint, req *GenerateTemplateRequest) (*GenerateTemplateResponse, error) {
	// Check if feature is enabled
	if !s.config.FeatureTemplateGenerator {
		return nil, ErrFeatureDisabled
	}

	// Check user quota
	quota, err := s.repo.GetUserQuota(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get user quota: %w", err)
	}

	if !quota.IsEnabled {
		return nil, ErrQuotaDisabled
	}

	if quota.IsExhausted() && quota.IsResetDue() {
		// Reset quota if due
		if err := s.repo.ResetQuota(ctx, userID); err != nil {
			return nil, fmt.Errorf("failed to reset quota: %w", err)
		}
		quota, _ = s.repo.GetUserQuota(ctx, userID)
	}

	if quota.IsExhausted() {
		return nil, ErrQuotaExceeded.WithDetails(map[string]interface{}{
			"quota_limit": quota.MonthlyLimit,
			"quota_used":  quota.MonthlyUsed,
			"reset_at":    quota.ResetAt.Format(time.RFC3339),
		})
	}

	// Check and increment rate limit atomically
	allowed, remaining, resetIn, rateWindow, err := s.repo.CheckAndIncrementRateLimit(ctx, userID, s.config.RateLimitPerMinute)
	if err != nil {
		return nil, fmt.Errorf("failed to check rate limit: %w", err)
	}
	if !allowed {
		return nil, ErrRateLimited.WithDetails(map[string]interface{}{
			"limit":     s.config.RateLimitPerMinute,
			"remaining": remaining,
			"resets_in": resetIn,
		})
	}

	// Build prompt
	prompt := s.buildTemplatePrompt(req)

	// Call Gemini with JSON generation config
	response, err := s.client.GenerateTemplate(ctx, prompt)
	if err != nil {
		// Log failed attempt
		s.repo.LogUsage(ctx, userID, FeatureTemplateGenerator, ActionGenerate, 0, false, getErrorCode(err), req.Purpose)
		// Rollback rate limit on failure
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, err
	}

	// Extract content and variables from response
	content, variables, err := s.parseTemplateResponse(response)
	if err != nil {
		// Log failed parsing
		s.repo.LogUsage(ctx, userID, FeatureTemplateGenerator, ActionGenerate, 0, false, "PARSE_ERROR", response)
		// Rollback rate limit on failure
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, ErrInvalidContent
	}

	// Validate content length
	if len(content) > 4096 {
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, ErrContentTooLong
	}

	// Increment usage (atomic operation)
	if err := s.repo.IncrementUsage(ctx, userID, FeatureTemplateGenerator); err != nil {
		// Rollback rate limit if usage increment fails
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		if err == ErrQuotaExceeded {
			return nil, err
		}
		return nil, fmt.Errorf("failed to increment usage: %w", err)
	}

	// Log successful generation
	s.repo.LogUsage(ctx, userID, FeatureTemplateGenerator, ActionGenerate, estimateTokens(response), true, "", req.Purpose)

	// Get updated quota
	updatedQuota, _ := s.repo.GetUserQuota(ctx, userID)

	return &GenerateTemplateResponse{
		ID:             generateID(),
		Content:        content,
		Variables:      variables,
		Category:       req.Category,
		QuotaRemaining: updatedQuota.Remaining(),
		CreatedAt:      time.Now().Format(time.RFC3339),
	}, nil
}

// buildTemplatePrompt builds the prompt for template generation
func (s *Service) buildTemplatePrompt(req *GenerateTemplateRequest) string {
	var sb strings.Builder

	sb.WriteString(`Kamu adalah AI assistant yang membuat template pesan WhatsApp.
Buat template yang:
1. Menggunakan variabel dengan format {{VARIABLE_NAME}}
2. Variabel menggunakan UPPERCASE_SNAKE_CASE
3. Pesan ringkas, jelas, dan sesuai tone yang diminta
4. Tidak menggunakan emoji berlebihan
5. Responsive untuk mobile (max 4096 karakter)
6. Dalam Bahasa Indonesia

Tugas:
1. Buat template pesan sesuai input user
2. Identifikasi dan ekstrak semua variabel yang diperlukan
3. Berikan deskripsi dan contoh untuk setiap variabel

OUTPUT FORMAT (Wajib JSON murni tanpa markdown triple backticks):
{
  "content": "template pesan dengan {{VARIABLE}}",
  "variables": [
    {"name": "NAMA_VARIABEL", "description": "Deskripsi variabel", "example": "Contoh nilai"}
  ]
}

USER INPUT:
Purpose: `)
	sb.WriteString(req.Purpose)

	if req.Category != "" {
		sb.WriteString("\nCategory: ")
		sb.WriteString(req.Category)
	}

	if req.Tone != "" {
		sb.WriteString("\nTone: ")
		sb.WriteString(req.Tone)
	}

	if req.Length != "" {
		sb.WriteString("\nLength: ")
		sb.WriteString(req.Length)
	}

	if len(req.Variables) > 0 {
		sb.WriteString("\nPredefined Variables: ")
		sb.WriteString(strings.Join(req.Variables, ", "))
	}

	return sb.String()
}

// parseTemplateResponse parses the AI response into content and variables
func (s *Service) parseTemplateResponse(response string) (string, []VariableInfo, error) {
	cleaned := stripMarkdownCodeBlocks(response)

	// Try to extract JSON string
	jsonStr := extractJSON(cleaned)
	if jsonStr == "" {
		jsonStr = cleaned
	}

	// Try to parse full JSON
	var parsed struct {
		Content   string `json:"content"`
		Variables []struct {
			Name        string `json:"name"`
			Description string `json:"description"`
			Example     string `json:"example"`
		} `json:"variables"`
	}

	if err := json.Unmarshal([]byte(jsonStr), &parsed); err == nil && strings.TrimSpace(parsed.Content) != "" {
		variables := make([]VariableInfo, len(parsed.Variables))
		for i, v := range parsed.Variables {
			variables[i] = VariableInfo{
				Name:        v.Name,
				Description: v.Description,
				Example:     v.Example,
			}
		}
		return cleanRawContent(parsed.Content), variables, nil
	}

	// Try parsing content field only (in case variables array was malformed or truncated)
	var contentOnly struct {
		Content string `json:"content"`
	}
	if err := json.Unmarshal([]byte(jsonStr), &contentOnly); err == nil && strings.TrimSpace(contentOnly.Content) != "" {
		finalContent := cleanRawContent(contentOnly.Content)
		return finalContent, extractVariables(finalContent), nil
	}

	// Fallback to clean raw content extraction
	finalContent := cleanRawContent(cleaned)
	return finalContent, extractVariables(finalContent), nil
}

// stripMarkdownCodeBlocks removes ```json ... ``` or ``` ... ``` syntax wrappers
func stripMarkdownCodeBlocks(text string) string {
	s := strings.TrimSpace(text)
	if strings.HasPrefix(s, "```") {
		if idx := strings.Index(s, "\n"); idx != -1 {
			s = s[idx+1:]
		} else {
			s = strings.TrimPrefix(s, "```")
		}
	}
	if strings.HasSuffix(s, "```") {
		s = strings.TrimSuffix(s, "```")
	}
	return strings.TrimSpace(s)
}

// cleanRawContent strips any leftover JSON key wrappers, markdown fences, or escaped newlines
func cleanRawContent(text string) string {
	s := stripMarkdownCodeBlocks(text)

	// Check if text is a JSON snippet containing "content": "..."
	if strings.HasPrefix(s, "{") || strings.Contains(s, `"content"`) {
		re := regexp.MustCompile(`"content"\s*:\s*"((?:[^"\\]|\\.)*)"`)
		if matches := re.FindStringSubmatch(s); len(matches) > 1 {
			var unescaped string
			if json.Unmarshal([]byte(`"`+matches[1]+`"`), &unescaped) == nil {
				return strings.TrimSpace(unescaped)
			}
			res := strings.ReplaceAll(matches[1], `\n`, "\n")
			res = strings.ReplaceAll(res, `\"`, `"`)
			return strings.TrimSpace(res)
		}
	}

	// Strip common JSON prefixes/suffixes
	s = strings.TrimPrefix(s, `{"content":`)
	s = strings.TrimPrefix(s, `"content":`)
	s = strings.TrimSpace(s)

	if strings.HasPrefix(s, `"`) && strings.HasSuffix(s, `"`) && len(s) >= 2 {
		s = s[1 : len(s)-1]
	}

	s = strings.ReplaceAll(s, `\n`, "\n")
	s = strings.ReplaceAll(s, `\"`, `"`)
	return strings.TrimSpace(s)
}

// extractVariables extracts variable names from content using regex
func extractVariables(content string) []VariableInfo {
	varPattern := regexp.MustCompile(`\{\{([A-Z][A-Z0-9_]*)\}\}`)
	matches := varPattern.FindAllStringSubmatch(content, -1)

	// Deduplicate
	seen := make(map[string]bool)
	var varNames []string
	for _, match := range matches {
		name := match[1]
		if !seen[name] {
			seen[name] = true
			varNames = append(varNames, name)
		}
	}

	// Convert to VariableInfo with default descriptions
	defaultDescs := map[string]string{
		"NAME":             "Nama lengkap",
		"PHONE":            "Nomor telepon",
		"EMAIL":            "Alamat email",
		"ORDER_ID":         "Nomor pesanan",
		"TOTAL_PRICE":      "Total harga",
		"ITEMS":            "Daftar barang",
		"DISCOUNT":         "Jumlah diskon",
		"DISCOUNT_CODE":    "Kode promo",
		"EXPIRY_DATE":      "Tanggal kedaluwarsa",
		"PRODUCT_NAME":      "Nama produk",
		"PRODUCT_PRICE":     "Harga produk",
		"DATE":             "Tanggal",
		"TIME":             "Waktu",
		"COMPANY_NAME":     "Nama perusahaan",
		"TRACKING_NUMBER":   "Nomor tracking",
	}

	// Generate realistic example values based on variable name
	exampleValues := map[string]string{
		"NAME":             "Budi Santoso",
		"PHONE":            "081234567890",
		"EMAIL":            "budi@email.com",
		"ORDER_ID":         "ORD-2024-001234",
		"TOTAL_PRICE":      "Rp 250.000",
		"ITEMS":            "2x Kaos Polos, 1x Celana Jeans",
		"DISCOUNT":         "30%",
		"DISCOUNT_CODE":    "PROMO30",
		"EXPIRY_DATE":       "31 Desember 2024",
		"PRODUCT_NAME":      "Kemeja Flanel Premium",
		"PRODUCT_PRICE":     "Rp 350.000",
		"DATE":             "25 Juli 2024",
		"TIME":             "14:30 WIB",
		"COMPANY_NAME":     "TokoSerbaAda",
		"TRACKING_NUMBER":   "JNE1234567890",
	}

	variables := make([]VariableInfo, len(varNames))
	for i, name := range varNames {
		desc, ok := defaultDescs[name]
		if !ok {
			desc = "Nilai dinamis"
		}
		example, ok := exampleValues[name]
		if !ok {
			example = "Contoh"
		}
		variables[i] = VariableInfo{
			Name:        name,
			Description: desc,
			Example:     example,
		}
	}

	return variables
}

// ============================================
// Quota Management
// ============================================

// GetQuota gets the quota status for a user
func (s *Service) GetQuota(ctx context.Context, userID uint) (*QuotaResponse, error) {
	quota, err := s.repo.GetUserQuota(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get quota: %w", err)
	}

	// Check if reset is due
	if quota.IsResetDue() {
		if err := s.repo.ResetQuota(ctx, userID); err != nil {
			return nil, fmt.Errorf("failed to reset quota: %w", err)
		}
		quota, _ = s.repo.GetUserQuota(ctx, userID)
	}

	// Get rate limit status
	_, rateLimitRemaining, resetIn, _ := s.repo.PeekRateLimit(ctx, userID, s.config.RateLimitPerMinute)

	return &QuotaResponse{
		MonthlyLimit:     quota.MonthlyLimit,
		MonthlyUsed:      quota.MonthlyUsed,
		MonthlyRemaining: quota.Remaining(),
		ResetAt:          quota.ResetAt.Format(time.RFC3339),
		IsResetDue:       quota.IsResetDue(),
		RateLimit: &RateLimitInfo{
			LimitPerMinute:       s.config.RateLimitPerMinute,
			RemainingThisMinute: rateLimitRemaining,
			ResetsAt:            fmt.Sprintf("%d seconds", resetIn),
		},
	}, nil
}

// GetAllQuotas gets all quotas for admin
func (s *Service) GetAllQuotas(ctx context.Context, page, limit int, search string) (*AdminQuotaListResponse, error) {
	quotas, total, err := s.repo.GetAllQuotas(ctx, page, limit, search)
	if err != nil {
		return nil, fmt.Errorf("failed to get quotas: %w", err)
	}

	return &AdminQuotaListResponse{
		Quotas: quotas,
		Pagination: &PaginationInfo{
			Page:  page,
			Limit: limit,
			Total: int(total),
		},
	}, nil
}

// UpdateQuota updates a user's quota
func (s *Service) UpdateQuota(ctx context.Context, adminID, userID uint, req *UpdateQuotaRequest) error {
	// Prevent admin from updating own quota through this endpoint
	if adminID == userID {
		return ErrCannotResetOwnQuota
	}

	monthlyLimit := 0
	if req.MonthlyLimit != nil {
		monthlyLimit = *req.MonthlyLimit
	}

	isEnabled := true
	if req.IsEnabled != nil {
		isEnabled = *req.IsEnabled
	}

	return s.repo.UpdateQuota(ctx, userID, monthlyLimit, isEnabled)
}

// ResetQuota resets a user's quota
func (s *Service) ResetQuota(ctx context.Context, adminID, userID uint) error {
	// Prevent admin from resetting own quota
	if adminID == userID {
		return ErrCannotResetOwnQuota
	}

	return s.repo.ResetQuota(ctx, userID)
}

// GetQuotaHistory gets the quota usage history for a user
func (s *Service) GetQuotaHistory(ctx context.Context, userID uint, page, limit int, startDate, endDate string) (*QuotaHistoryResponse, error) {
	history, total, err := s.repo.GetUserQuotaHistory(ctx, userID, page, limit, startDate, endDate)
	if err != nil {
		return nil, fmt.Errorf("failed to get history: %w", err)
	}

	return &QuotaHistoryResponse{
		History: history,
		Pagination: &PaginationInfo{
			Page:  page,
			Limit: limit,
			Total: int(total),
		},
	}, nil
}

// ============================================
// Validation
// ============================================

// ValidateGenerateRequest validates the generate template request
func (s *Service) ValidateGenerateRequest(req *GenerateTemplateRequest) error {
	if len(req.Purpose) < 5 || len(req.Purpose) > 500 {
		return ErrInvalidPurpose
	}

	if req.Category != "" && !IsValidCategory(req.Category) {
		return ErrInvalidCategory
	}

	if req.Tone != "" && !IsValidTone(req.Tone) {
		return ErrInvalidTone
	}

	if req.Length != "" && !IsValidLength(req.Length) {
		return ErrInvalidLength
	}

	if len(req.Variables) > 10 {
		return ErrTooManyVariables
	}

	// Validate variable names format
	varPattern := regexp.MustCompile(`^[A-Z][A-Z0-9_]*$`)
	for _, v := range req.Variables {
		if !varPattern.MatchString(v) {
			return ErrInvalidVariableFormat
		}
	}

	return nil
}

// ============================================
// Helper Functions
// ============================================

func generateID() string {
	return fmt.Sprintf("temp_%d_%d", time.Now().UnixNano(), time.Now().Unix()%10000)
}

func getErrorCode(err error) string {
	if err != nil {
		if aiErr, ok := err.(*AIError); ok {
			return aiErr.Code
		}
		return "UNKNOWN"
	}
	return ""
}

func estimateTokens(text string) int {
	// Rough estimation: ~4 characters per token
	return len(text) / 4
}

func cleanJSONResponse(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if strings.HasPrefix(trimmed, "```json") {
		trimmed = strings.TrimPrefix(trimmed, "```json")
	} else if strings.HasPrefix(trimmed, "```") {
		trimmed = strings.TrimPrefix(trimmed, "```")
	}
	if strings.HasSuffix(trimmed, "```") {
		trimmed = strings.TrimSuffix(trimmed, "```")
	}
	return strings.TrimSpace(trimmed)
}

// ============================================
// AI Chat Summarizer (Fase P3)
// ============================================

// SummarizeChat analyzes conversation history and returns a structured briefing for CS agents.
func (s *Service) SummarizeChat(ctx context.Context, userID uint, req *ChatSummarizeRequest) (*ChatSummarizeResponse, error) {
	if !s.config.FeatureSummarizer {
		return nil, ErrFeatureDisabled
	}

	// Quota check
	quota, err := s.repo.GetUserQuota(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get user quota: %w", err)
	}
	if !quota.IsEnabled {
		return nil, ErrQuotaDisabled
	}
	if quota.IsExhausted() && quota.IsResetDue() {
		if err := s.repo.ResetQuota(ctx, userID); err != nil {
			return nil, fmt.Errorf("failed to reset quota: %w", err)
		}
		quota, _ = s.repo.GetUserQuota(ctx, userID)
	}
	if quota.IsExhausted() {
		return nil, ErrQuotaExceeded.WithDetails(map[string]interface{}{
			"quota_limit": quota.MonthlyLimit,
			"quota_used":  quota.MonthlyUsed,
			"reset_at":    quota.ResetAt.Format(time.RFC3339),
		})
	}

	// Rate limit check
	allowed, remaining, resetIn, rateWindow, err := s.repo.CheckAndIncrementRateLimit(ctx, userID, s.config.RateLimitPerMinute)
	if err != nil {
		return nil, fmt.Errorf("failed to check rate limit: %w", err)
	}
	if !allowed {
		return nil, ErrRateLimited.WithDetails(map[string]interface{}{
			"limit":     s.config.RateLimitPerMinute,
			"remaining": remaining,
			"resets_in": resetIn,
		})
	}

	// Prepare messages
	messages := req.Messages
	if len(messages) == 0 && req.ConversationID > 0 && s.inboxRepo != nil {
		history, err := s.inboxRepo.GetRecentMessages(req.ConversationID, 30)
		if err != nil {
			s.repo.RollbackRateLimit(ctx, userID, rateWindow)
			return nil, fmt.Errorf("failed to fetch conversation messages: %w", err)
		}
		for _, m := range history {
			sender := "customer"
			if m.IsInternalNote {
				sender = "internal_note"
			} else if m.Direction == "outbound" {
				sender = "agent"
			}
			messages = append(messages, ChatMessageInput{
				Sender: sender,
				Text:   m.Body,
				Time:   m.CreatedAt.Format("15:04"),
			})
		}
	}

	if len(messages) == 0 {
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, errors.New("tidak ada pesan dalam percakapan untuk diringkas")
	}

	lang := req.Language
	if lang == "" {
		lang = "id"
	}

	prompt := s.buildSummarizePrompt(messages, lang)
	geminiResp, err := s.client.GenerateTextWithConfig(ctx, prompt, &GeminiGenerationConfig{
		Temperature:     0.2,
		MaxOutputTokens: 1024,
		JSONMode:        true,
	})
	if err != nil {
		s.repo.LogUsage(ctx, userID, FeatureSummarizer, ActionSummarize, 0, false, getErrorCode(err), fmt.Sprintf("conv_%d", req.ConversationID))
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, err
	}

	var res ChatSummarizeResponse
	cleanJSON := cleanJSONResponse(geminiResp)
	if err := json.Unmarshal([]byte(cleanJSON), &res); err != nil {
		s.repo.LogUsage(ctx, userID, FeatureSummarizer, ActionSummarize, 0, false, "PARSE_ERROR", geminiResp)
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, ErrInvalidContent.WithMessage("failed to parse AI summary response")
	}

	if err := s.repo.IncrementUsage(ctx, userID, FeatureSummarizer); err != nil {
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, err
	}

	s.repo.LogUsage(ctx, userID, FeatureSummarizer, ActionSummarize, estimateTokens(geminiResp), true, "", fmt.Sprintf("conv_%d", req.ConversationID))
	updatedQuota, _ := s.repo.GetUserQuota(ctx, userID)
	res.QuotaRemaining = updatedQuota.Remaining()

	return &res, nil
}

func (s *Service) buildSummarizePrompt(messages []ChatMessageInput, language string) string {
	var sb strings.Builder
	lang := "Bahasa Indonesia"
	if language == "en" {
		lang = "English"
	}

	sb.WriteString(fmt.Sprintf(`Anda adalah asisten AI Co-Pilot Customer Service profesional untuk WhatsApp Business.
Tugas Anda adalah membaca dan menganalisis percakapan chat antara Pelanggan (Customer) dan Tim CS/Agen berikut, lalu menghasilkan ringkasan terstruktur dalam %s.

Format output HARUS berupa JSON murni dengan schema persis seperti ini:
{
  "customer_intent": "Inti keluhan, pertanyaan, atau kebutuhan utama pelanggan dalam 1-2 kalimat jelas",
  "context_summary": "Ringkasan situasi, latar belakang masalah, dan apa saja yang sudah dibahas/dicoba sebelumnya",
  "action_points": [
    "Tindakan konkret 1 yang harus segera dilakukan agen CS",
    "Tindakan konkret 2"
  ],
  "key_topics": ["Topik1", "Topik2", "Topik3"],
  "sentiment": "positive"
}

Pedoman penting:
- "sentiment" harus salah satu dari: "positive", "neutral", "negative", "urgent" (gunakan "urgent" jika pelanggan marah atau komplain mendesak).
- "action_points" maksimal 3 butir actionable dan jelas bagi CS berikutnya.
- "customer_intent" langsung ke inti masalah tanpa berbelit-belit.

Berikut adalah riwayat percakapan:
`, lang))

	for i, msg := range messages {
		senderLabel := "Pelanggan"
		if msg.Sender == "agent" {
			senderLabel = "Agen CS"
		} else if msg.Sender == "internal_note" {
			senderLabel = "Catatan Internal Tim"
		} else if msg.Sender == "system" {
			senderLabel = "Sistem"
		}
		sb.WriteString(fmt.Sprintf("%d. [%s]: %s\n", i+1, senderLabel, msg.Text))
	}

	sb.WriteString("\nKembalikan HANYA JSON valid sesuai schema di atas tanpa markdown code fences.")
	return sb.String()
}

// ============================================
// AI Smart Reply Suggestions (Fase P3)
// ============================================

// GenerateSmartReplies suggests 3 ready-to-send context-aware customer service replies.
func (s *Service) GenerateSmartReplies(ctx context.Context, userID uint, req *SmartReplyRequest) (*SmartReplyResponse, error) {
	if !s.config.FeatureSmartReply {
		return nil, ErrFeatureDisabled
	}

	// Quota check
	quota, err := s.repo.GetUserQuota(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("failed to get user quota: %w", err)
	}
	if !quota.IsEnabled {
		return nil, ErrQuotaDisabled
	}
	if quota.IsExhausted() && quota.IsResetDue() {
		if err := s.repo.ResetQuota(ctx, userID); err != nil {
			return nil, fmt.Errorf("failed to reset quota: %w", err)
		}
		quota, _ = s.repo.GetUserQuota(ctx, userID)
	}
	if quota.IsExhausted() {
		return nil, ErrQuotaExceeded.WithDetails(map[string]interface{}{
			"quota_limit": quota.MonthlyLimit,
			"quota_used":  quota.MonthlyUsed,
			"reset_at":    quota.ResetAt.Format(time.RFC3339),
		})
	}

	// Rate limit check
	allowed, remaining, resetIn, rateWindow, err := s.repo.CheckAndIncrementRateLimit(ctx, userID, s.config.RateLimitPerMinute)
	if err != nil {
		return nil, fmt.Errorf("failed to check rate limit: %w", err)
	}
	if !allowed {
		return nil, ErrRateLimited.WithDetails(map[string]interface{}{
			"limit":     s.config.RateLimitPerMinute,
			"remaining": remaining,
			"resets_in": resetIn,
		})
	}

	// Prepare messages
	messages := req.Messages
	if len(messages) == 0 && req.ConversationID > 0 && s.inboxRepo != nil {
		history, err := s.inboxRepo.GetRecentMessages(req.ConversationID, 15)
		if err != nil {
			s.repo.RollbackRateLimit(ctx, userID, rateWindow)
			return nil, fmt.Errorf("failed to fetch conversation messages: %w", err)
		}
		for _, m := range history {
			sender := "customer"
			if m.IsInternalNote {
				sender = "internal_note"
			} else if m.Direction == "outbound" {
				sender = "agent"
			}
			messages = append(messages, ChatMessageInput{
				Sender: sender,
				Text:   m.Body,
				Time:   m.CreatedAt.Format("15:04"),
			})
		}
	}

	if len(messages) == 0 {
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, errors.New("tidak ada pesan untuk membuat saran balasan")
	}

	tone := req.Tone
	if tone == "" {
		tone = "friendly"
	}
	lang := req.Language
	if lang == "" {
		lang = "id"
	}

	prompt := s.buildSmartReplyPrompt(messages, tone, lang)
	geminiResp, err := s.client.GenerateTextWithConfig(ctx, prompt, &GeminiGenerationConfig{
		Temperature:     0.5,
		MaxOutputTokens: 800,
		JSONMode:        true,
	})
	if err != nil {
		s.repo.LogUsage(ctx, userID, FeatureSmartReply, ActionSuggest, 0, false, getErrorCode(err), fmt.Sprintf("conv_%d", req.ConversationID))
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, err
	}

	var res SmartReplyResponse
	cleanJSON := cleanJSONResponse(geminiResp)
	if err := json.Unmarshal([]byte(cleanJSON), &res); err != nil {
		s.repo.LogUsage(ctx, userID, FeatureSmartReply, ActionSuggest, 0, false, "PARSE_ERROR", geminiResp)
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, ErrInvalidContent.WithMessage("failed to parse AI smart reply suggestions")
	}

	if err := s.repo.IncrementUsage(ctx, userID, FeatureSmartReply); err != nil {
		s.repo.RollbackRateLimit(ctx, userID, rateWindow)
		return nil, err
	}

	s.repo.LogUsage(ctx, userID, FeatureSmartReply, ActionSuggest, estimateTokens(geminiResp), true, "", fmt.Sprintf("conv_%d", req.ConversationID))
	updatedQuota, _ := s.repo.GetUserQuota(ctx, userID)
	res.QuotaRemaining = updatedQuota.Remaining()

	return &res, nil
}

func (s *Service) buildSmartReplyPrompt(messages []ChatMessageInput, tone string, language string) string {
	var sb strings.Builder
	lang := "Bahasa Indonesia"
	if language == "en" {
		lang = "English"
	}
	toneDesc := "ramah, solutif, empatik, dan profesional khas CS WhatsApp Business"
	if tone == "formal" {
		toneDesc = "formal, santun, lugas, dan sangat profesional"
	} else if tone == "concise" {
		toneDesc = "singkat, padat, langsung menjawab poin pelanggan"
	}

	sb.WriteString(fmt.Sprintf(`Anda adalah asisten AI Co-Pilot untuk agen Customer Service WhatsApp Business.
Tugas Anda adalah menganalisis pesan terakhir dari pelanggan dan riwayat percakapan sebelumnya, lalu membuat 3 rekomendasi balasan cerdas (Smart Reply Suggestions) yang siap dikirimkan dalam %s dengan gaya bicara %s.

Format output HARUS berupa JSON murni dengan schema persis seperti ini:
{
  "suggestions": [
    {
      "label": "Judul singkat 2-4 kata (contoh: Konfirmasi Kendala / Berikan Estimasi / Tanyakan Detail)",
      "text": "Kalimat balasan lengkap yang sopan dan siap dikirimkan ke pelanggan via WhatsApp",
      "tone": "%s"
    },
    {
      "label": "Judul opsi kedua",
      "text": "Kalimat balasan opsi kedua",
      "tone": "%s"
    },
    {
      "label": "Judul opsi ketiga",
      "text": "Kalimat balasan opsi ketiga",
      "tone": "%s"
    }
  ]
}

Pedoman:
1. Rekomendasi 1: Balasan langsung menjawab / mengkonfirmasi solusi atau informasi yang ditanyakan pelanggan.
2. Rekomendasi 2: Balasan klarifikasi / menanyakan detail tambahan yang relevan dengan sopan.
3. Rekomendasi 3: Balasan alternatif / alternatif penanganan ramah atau tindak lanjut.
4. Gunakan bahasa yang natural, hangat, dan tidak terdengar seperti robot kaku.

Berikut adalah riwayat percakapan:
`, lang, toneDesc, tone, tone, tone))

	for i, msg := range messages {
		senderLabel := "Pelanggan"
		if msg.Sender == "agent" {
			senderLabel = "Agen CS"
		} else if msg.Sender == "internal_note" {
			senderLabel = "Catatan Internal"
		}
		sb.WriteString(fmt.Sprintf("%d. [%s]: %s\n", i+1, senderLabel, msg.Text))
	}

	sb.WriteString("\nKembalikan HANYA JSON valid sesuai schema di atas tanpa markdown code fences.")
	return sb.String()
}
