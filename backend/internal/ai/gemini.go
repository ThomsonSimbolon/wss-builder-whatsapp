package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"strings"
	"time"
)

// GeminiClient talks to the AI provider. The provider (api.koboillm.com) exposes
// an OpenAI-compatible surface, so requests use POST {baseURL}/chat/completions
// with a Bearer token rather than the Gemini native generateContent shape.
type GeminiClient struct {
	apiKey  string
	model   string
	baseURL string
	client  *http.Client
}

// chatRequest is the OpenAI-compatible chat completion request body.
type chatRequest struct {
	Model          string          `json:"model"`
	Messages       []chatMessage   `json:"messages"`
	Temperature    float64         `json:"temperature,omitempty"`
	MaxTokens      int             `json:"max_tokens,omitempty"`
	ResponseFormat *responseFormat `json:"response_format,omitempty"`
}

type chatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type responseFormat struct {
	Type string `json:"type"`
}

// chatResponse is the OpenAI-compatible chat completion response body.
type chatResponse struct {
	Choices []chatChoice  `json:"choices"`
	Usage   *chatUsage    `json:"usage,omitempty"`
	Error   *apiErrorBody `json:"error,omitempty"`
}

type chatChoice struct {
	Message      chatMessage `json:"message"`
	FinishReason string      `json:"finish_reason"`
}

type chatUsage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

// apiErrorBody covers both the OpenAI error envelope and FastAPI-style {"detail": ...}.
type apiErrorBody struct {
	Message string `json:"message"`
	Type    string `json:"type"`
}

// GeminiGenerationConfig holds provider-agnostic generation options.
type GeminiGenerationConfig struct {
	Temperature     float64
	MaxOutputTokens int
	// JSONMode asks the provider to guarantee a JSON object response.
	JSONMode bool
}

// NewGeminiClient creates a new AI client
func NewGeminiClient(apiKey, model, baseURL string) *GeminiClient {
	return &GeminiClient{
		apiKey:  apiKey,
		model:   model,
		baseURL: strings.TrimRight(baseURL, "/"),
		client: &http.Client{
			Timeout: 30 * time.Second,
		},
	}
}

// GenerateText sends a text generation request to the AI provider
func (c *GeminiClient) GenerateText(ctx context.Context, prompt string) (string, error) {
	return c.GenerateTextWithConfig(ctx, prompt, nil)
}

// GenerateTextWithConfig sends a text generation request with custom config
func (c *GeminiClient) GenerateTextWithConfig(ctx context.Context, prompt string, config *GeminiGenerationConfig) (string, error) {
	if c.apiKey == "" {
		return "", ErrGeminiAPIKeyMissing
	}

	// Set default config
	if config == nil {
		config = &GeminiGenerationConfig{
			Temperature:     0.7,
			MaxOutputTokens: 1024,
		}
	}

	// Build request
	reqBody := chatRequest{
		Model:       c.model,
		Messages:    []chatMessage{{Role: "user", Content: prompt}},
		Temperature: config.Temperature,
		MaxTokens:   config.MaxOutputTokens,
	}
	if config.JSONMode {
		reqBody.ResponseFormat = &responseFormat{Type: "json_object"}
	}

	jsonBody, err := json.Marshal(reqBody)
	if err != nil {
		return "", fmt.Errorf("failed to marshal request: %w", err)
	}

	url := c.baseURL + "/chat/completions"

	// Create request
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewBuffer(jsonBody))
	if err != nil {
		return "", fmt.Errorf("failed to create request: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.apiKey)

	// Send request
	resp, err := c.client.Do(req)
	if err != nil {
		log.Printf("[ERROR] AI request to %s failed: %v", c.endpointForLog(), err)
		if errors.Is(err, context.DeadlineExceeded) || strings.Contains(err.Error(), "timeout") {
			return "", ErrGeminiTimeout
		}
		return "", ErrGeminiUnavailable
	}
	defer resp.Body.Close()

	// Read response body
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		log.Printf("[ERROR] Failed to read AI response from %s: %v", c.endpointForLog(), err)
		return "", ErrGeminiUnavailable
	}

	// Check HTTP status
	if resp.StatusCode != http.StatusOK {
		return "", c.mapHTTPError(resp.StatusCode, body)
	}

	// Parse response
	var chatResp chatResponse
	if err := json.Unmarshal(body, &chatResp); err != nil {
		log.Printf("[ERROR] Unparseable AI response from %s: %v. Body: %s",
			c.endpointForLog(), err, truncate(string(body), 500))
		return "", ErrGeminiAPIError
	}

	// Some gateways report failures inside a 200 response
	if chatResp.Error != nil {
		return "", c.mapHTTPError(http.StatusBadGateway, body)
	}

	if len(chatResp.Choices) == 0 {
		log.Printf("[ERROR] AI response from %s contained no choices. Body: %s",
			c.endpointForLog(), truncate(string(body), 500))
		return "", ErrInvalidContent.WithMessage("no completion returned from AI service")
	}

	content := strings.TrimSpace(chatResp.Choices[0].Message.Content)
	if content == "" {
		log.Printf("[ERROR] AI response from %s had empty content (finish_reason=%s)",
			c.endpointForLog(), chatResp.Choices[0].FinishReason)
		return "", ErrInvalidContent.WithMessage("empty content returned from AI service")
	}

	return content, nil
}

// endpointForLog returns the target endpoint without the API key, safe to log.
func (c *GeminiClient) endpointForLog() string {
	return fmt.Sprintf("%s/chat/completions (model %s)", c.baseURL, c.model)
}

// mapHTTPError turns an upstream HTTP failure into a specific AI error, and logs
// the upstream detail so the real cause is never lost behind a generic message.
func (c *GeminiClient) mapHTTPError(statusCode int, body []byte) error {
	var envelope struct {
		Error  *apiErrorBody `json:"error"`
		Detail string        `json:"detail"`
	}
	upstreamMsg := ""
	if json.Unmarshal(body, &envelope) == nil {
		if envelope.Error != nil {
			upstreamMsg = envelope.Error.Message
		} else {
			upstreamMsg = envelope.Detail
		}
	}

	log.Printf("[ERROR] AI service %s returned HTTP %d: %s",
		c.endpointForLog(), statusCode, truncate(firstNonEmpty(upstreamMsg, string(body)), 500))

	switch statusCode {
	case http.StatusUnauthorized, http.StatusForbidden:
		return ErrGeminiUnauthorized
	case http.StatusNotFound, http.StatusMethodNotAllowed:
		return ErrGeminiEndpointNotFound
	case http.StatusTooManyRequests:
		return ErrGeminiRateLimited
	case http.StatusRequestTimeout, http.StatusGatewayTimeout:
		return ErrGeminiTimeout
	case http.StatusServiceUnavailable:
		return ErrGeminiUnavailable
	}

	lower := strings.ToLower(upstreamMsg)
	if strings.Contains(lower, "model") &&
		(strings.Contains(lower, "not found") || strings.Contains(lower, "not exist") || strings.Contains(lower, "invalid")) {
		return ErrGeminiModelNotFound
	}
	if strings.Contains(lower, "quota") {
		return ErrGeminiQuotaExceeded
	}
	if strings.Contains(lower, "rate") {
		return ErrGeminiRateLimited
	}

	return ErrGeminiAPIError
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}

func truncate(s string, max int) string {
	if len(s) <= max {
		return s
	}
	return s[:max] + "..."
}

// GenerateStructuredJSON sends a request expecting a structured JSON response
func (c *GeminiClient) GenerateStructuredJSON(ctx context.Context, prompt string) (json.RawMessage, error) {
	config := &GeminiGenerationConfig{
		Temperature:     0.7,
		MaxOutputTokens: 2048,
		JSONMode:        true,
	}

	response, err := c.GenerateTextWithConfig(ctx, prompt, config)
	if err != nil {
		return nil, err
	}

	// Try to parse as JSON
	var result json.RawMessage
	if err := json.Unmarshal([]byte(response), &result); err != nil {
		// Try to extract JSON from the response (models sometimes wrap it in prose)
		extracted := extractJSON(response)
		if extracted == "" {
			return nil, ErrInvalidContent.WithMessage("response is not valid JSON")
		}
		return json.RawMessage(extracted), nil
	}

	return result, nil
}

// extractJSON tries to extract JSON from a text that might contain extra text
func extractJSON(text string) string {
	// Find the first { and last }
	start := strings.Index(text, "{")
	end := strings.LastIndex(text, "}")

	if start == -1 || end == -1 || start >= end {
		return ""
	}

	return text[start : end+1]
}

// GenerateTemplate calls the AI provider to generate a template
func (c *GeminiClient) GenerateTemplate(ctx context.Context, prompt string) (string, error) {
	return c.GenerateTextWithConfig(ctx, prompt, &GeminiGenerationConfig{
		Temperature:     0.7,
		MaxOutputTokens: 2048,
		JSONMode:        true,
	})
}
