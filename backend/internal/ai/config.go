package ai

import (
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/spf13/viper"
)

// Config holds all AI-related configuration from environment variables
type Config struct {
	// Gemini API
	GeminiAPIKey  string
	GeminiModel   string
	GeminiBaseURL string

	// Quota settings
	DefaultMonthlyQuota int

	// Rate limiting
	RateLimitPerMinute int
	RateLimitPerDay    int

	// Feature flags
	FeatureTemplateGenerator bool
	FeatureSmartReply        bool
	FeatureSummarizer        bool
	FeatureContactIntel      bool
	FeaturePerformance       bool
}

// LoadConfig reads configuration from the .env file and environment variables.
// Environment variables take precedence, matching pkg/config behaviour.
func LoadConfig() *Config {
	cfg := buildConfig()

	// Surface the effective AI configuration at startup so a misconfiguration is
	// visible immediately instead of only when a user tries to generate.
	keyState := "MISSING"
	if cfg.GeminiAPIKey != "" {
		keyState = fmt.Sprintf("set (%d chars)", len(cfg.GeminiAPIKey))
	}
	log.Printf("[INFO] ai: config loaded (base_url=%s, model=%s, api_key=%s, monthly_quota=%d, rate_limit=%d/min)",
		cfg.GeminiBaseURL, cfg.GeminiModel, keyState, cfg.DefaultMonthlyQuota, cfg.RateLimitPerMinute)

	return cfg
}

func buildConfig() *Config {
	return &Config{
		// Gemini API
		GeminiAPIKey:  getEnv("GEMINI_API_KEY", ""),
		GeminiModel:   getEnv("GEMINI_MODEL", "gemini-2.5-flash"),
		GeminiBaseURL: getEnv("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/openai"),

		// Quota settings
		DefaultMonthlyQuota: getEnvInt("AI_DEFAULT_MONTHLY_QUOTA", 100),

		// Rate limiting
		RateLimitPerMinute: getEnvInt("AI_RATE_LIMIT_PER_MINUTE", 10),
		RateLimitPerDay:    getEnvInt("AI_RATE_LIMIT_PER_DAY", 500),

		// Feature flags
		FeatureTemplateGenerator: getEnvBool("AI_FEATURE_TEMPLATE_GENERATOR", true),
		FeatureSmartReply:        getEnvBool("AI_FEATURE_SMART_REPLY", true),
		FeatureSummarizer:        getEnvBool("AI_FEATURE_SUMMARIZER", true),
		FeatureContactIntel:      getEnvBool("AI_FEATURE_CONTACT_INTEL", true),
		FeaturePerformance:       getEnvBool("AI_FEATURE_PERFORMANCE_INSIGHTS", true),
	}
}

// GetNextMonthReset returns the first day of the next month at midnight UTC+7
func GetNextMonthReset() time.Time {
	now := time.Now()
	// Location for WIB (UTC+7)
	loc := time.FixedZone("WIB", 7*60*60)
	now = now.In(loc)

	// Get first day of next month
	year := now.Year()
	month := now.Month() + 1
	day := 1

	if month > 12 {
		month = 1
		year++
	}

	return time.Date(year, month, day, 0, 0, 0, 0, loc)
}

// Helper functions

var envFileViper *viper.Viper

func initEnvFileViper() *viper.Viper {
	v := viper.New()
	v.SetConfigFile(".env")
	v.SetConfigType("dotenv")
	_ = v.ReadInConfig()
	return v
}

// getEnv resolves a setting. It prioritizes explicit values in the .env file
// over ambient system environment variables, preventing system-wide OS env vars
// (like GEMINI_API_KEY=AIza...) from overriding project-level .env settings (sk-...).
func getEnv(key, defaultValue string) string {
	if envFileViper == nil {
		envFileViper = initEnvFileViper()
	}

	if val := strings.TrimSpace(envFileViper.GetString(key)); val != "" {
		return val
	}
	if value := strings.TrimSpace(viper.GetString(key)); value != "" {
		return value
	}
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := getEnv(key, ""); value != "" {
		if intVal, err := strconv.Atoi(value); err == nil {
			return intVal
		}
	}
	return defaultValue
}

func getEnvBool(key string, defaultValue bool) bool {
	if value := getEnv(key, ""); value != "" {
		return value == "true" || value == "1"
	}
	return defaultValue
}
