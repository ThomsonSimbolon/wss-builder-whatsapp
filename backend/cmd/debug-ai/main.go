package main

import (
	"context"
	"fmt"
	"os"
	"strings"

	"github.com/wss-builder/backend/internal/ai"
)

func main() {
	fmt.Println("=== AI Config Debug ===\n")

	// Read AI config
	aiConfig := ai.LoadConfig()

	fmt.Printf("\n--- AI Configuration ---\n")
	fmt.Printf("API Key:       %s\n", maskKey(aiConfig.GeminiAPIKey))
	fmt.Printf("Model:         %s\n", aiConfig.GeminiModel)
	fmt.Printf("Base URL:      %s\n", aiConfig.GeminiBaseURL)
	fmt.Printf("Monthly Quota: %d\n", aiConfig.DefaultMonthlyQuota)
	fmt.Printf("Rate Limit:    %d/min\n", aiConfig.RateLimitPerMinute)

	// Test API call
	fmt.Printf("\n--- Testing API Call ---\n")
	if aiConfig.GeminiAPIKey == "" {
		fmt.Println("✗ ERROR: API Key is EMPTY!")
		os.Exit(1)
	}

	// Create client
	client := ai.NewGeminiClient(
		aiConfig.GeminiAPIKey,
		aiConfig.GeminiModel,
		aiConfig.GeminiBaseURL,
	)

	// Make a simple test call
	ctx := context.Background()
	response, err := client.GenerateText(ctx, "Say hello in one word")

	if err != nil {
		fmt.Printf("✗ API Call FAILED: %v\n", err)

		// Try to get more details
		if strings.Contains(err.Error(), "401") || strings.Contains(err.Error(), "unauthorized") {
			fmt.Println("\nThis indicates the API key was rejected by the provider.")
			fmt.Println("Possible causes:")
			fmt.Println("  1. API key is invalid or expired")
			fmt.Println("  2. API key doesn't have access to this model")
			fmt.Println("  3. API key quota has been exceeded")
			fmt.Println("  4. The key has been revoked")
		}
		os.Exit(1)
	}

	fmt.Printf("✓ API Call SUCCESS!\n")
	fmt.Printf("Response: %s\n", response)
	fmt.Println("\n=== All checks passed ===")
}

func maskKey(key string) string {
	if len(key) < 8 {
		return "***"
	}
	return key[:4] + "..." + key[len(key)-4:]
}
