package mail

import (
	"context"
	"fmt"
	"time"

	"github.com/resend/resend-go/v4"
	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
)

// ResendClient handles sending emails via the official Resend Go SDK (v4).
type ResendClient struct {
	client    *resend.Client
	fromEmail string
	apiKey    string
}

// NewResendClient initializes a new Resend email client using the official SDK.
func NewResendClient(apiKey, fromEmail string) *ResendClient {
	if fromEmail == "" {
		fromEmail = "TECH WSS <onboarding@resend.dev>"
	}

	var client *resend.Client
	if apiKey != "" {
		client = resend.NewClient(apiKey)
	}

	return &ResendClient{
		client:    client,
		fromEmail: fromEmail,
		apiKey:    apiKey,
	}
}

// IsConfigured returns true if a Resend API key is provided.
func (c *ResendClient) IsConfigured() bool {
	return c.client != nil && c.apiKey != ""
}

// SendOTPEmail sends a 6-digit OTP verification email to the user using the official Resend SDK.
func (c *ResendClient) SendOTPEmail(ctx context.Context, toEmail, otpCode string) error {
	// If API key is not configured, log OTP for local dev/testing
	if !c.IsConfigured() {
		logger.Warn("[DEV MODE] Resend API key not configured. Simulated OTP email dispatch:",
			zap.String("to", toEmail),
			zap.String("otp_code", otpCode),
		)
		return nil
	}

	htmlContent := fmt.Sprintf(`
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Kode Verifikasi TECH WSS</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
  <div style="max-width: 500px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
    <div style="background-color: #0f172a; padding: 24px 32px; text-align: left;">
      <h2 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.5px;">TECH WSS</h2>
      <p style="color: #94a3b8; margin: 4px 0 0 0; font-size: 12px;">Enterprise WhatsApp Engine</p>
    </div>
    <div style="padding: 32px;">
      <h3 style="margin: 0 0 12px 0; color: #0f172a; font-size: 18px; font-weight: 600;">Verifikasi Masuk Dua Langkah (2FA)</h3>
      <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.6; color: #475569;">
        Kami menerima permintaan masuk ke akun TECH WSS Anda. Gunakan 6-digit kode verifikasi keamanan di bawah ini untuk melanjutkan ke dashboard:
      </p>
      
      <div style="background-color: #f1f5f9; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 18px; text-align: center; margin-bottom: 24px;">
        <span style="font-family: 'Courier New', Courier, monospace; font-size: 34px; font-weight: 700; letter-spacing: 8px; color: #059669;">%s</span>
      </div>

      <p style="margin: 0 0 8px 0; font-size: 13px; color: #64748b; line-height: 1.5;">
        ⏱️ Kode ini hanya berlaku selama <strong>5 menit</strong>.
      </p>
      <p style="margin: 0; font-size: 13px; color: #ef4444; line-height: 1.5;">
        🔒 Demi keamanan, jangan pernah membagikan kode verifikasi ini kepada siapa pun.
      </p>
    </div>
    <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 32px; font-size: 12px; color: #94a3b8; text-align: center;">
      Jika Anda tidak melakukan permintaan masuk ini, abaikan email ini atau segera hubungi IT Administrator Anda.<br/>
      &copy; %d TECH WSS Enterprise Console. All rights reserved.
    </div>
  </div>
</body>
</html>
`, otpCode, time.Now().Year())

	params := &resend.SendEmailRequest{
		From:    c.fromEmail,
		To:      []string{toEmail},
		Subject: fmt.Sprintf("[%s] Kode Masuk TECH WSS Enterprise", otpCode),
		Html:    htmlContent,
	}

	sent, err := c.client.Emails.SendWithContext(ctx, params)
	if err != nil {
		logger.Warn("[RESEND FALLBACK] Dispatch failed (Resend free tier only sends to account owner email or verified domains). Logging OTP code:",
			zap.String("to", toEmail),
			zap.String("otp_code", otpCode),
			zap.Error(err),
		)
		// Fallback: don't crash login for local testing/unverified addresses
		return nil
	}

	logger.Info("resend: OTP email successfully dispatched via official SDK",
		zap.String("to", toEmail),
		zap.String("email_id", sent.Id),
	)
	return nil
}
