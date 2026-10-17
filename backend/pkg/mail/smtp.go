package mail

import (
	"context"
	"crypto/tls"
	"fmt"
	"net"
	"net/smtp"
	"strings"
	"time"

	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
)

// SMTPConfig holds parameters required to connect and authenticate with an SMTP server.
type SMTPConfig struct {
	Host     string
	Port     int
	User     string
	Password string
	FromName string
}

// SMTPClient implements the Mailer interface using standard SMTP (supports Gmail, Outlook, custom SMTP).
type SMTPClient struct {
	cfg SMTPConfig
}

// NewSMTPClient creates a new SMTP client.
func NewSMTPClient(cfg SMTPConfig) *SMTPClient {
	// Clean password: strip any whitespace (e.g. Google 4x4 app password formatting)
	cfg.Password = strings.ReplaceAll(cfg.Password, " ", "")
	if cfg.Port == 0 {
		cfg.Port = 587
	}
	if cfg.FromName == "" {
		cfg.FromName = "TECH WSS"
	}

	return &SMTPClient{cfg: cfg}
}

// IsConfigured returns true if all mandatory SMTP credentials are provided.
func (c *SMTPClient) IsConfigured() bool {
	return strings.TrimSpace(c.cfg.Host) != "" &&
		strings.TrimSpace(c.cfg.User) != "" &&
		strings.TrimSpace(c.cfg.Password) != ""
}

// SendOTPEmail sends a 6-digit OTP email via SMTP with STARTTLS or direct SSL.
func (c *SMTPClient) SendOTPEmail(ctx context.Context, toEmail, otpCode string) error {
	toEmail = strings.TrimSpace(toEmail)

	if !c.IsConfigured() {
		logger.Warn("[DEV MODE] SMTP not configured. Simulated OTP email dispatch:",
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

	subject := fmt.Sprintf("[%s] Kode Masuk TECH WSS Enterprise", otpCode)
	fromFormatted := fmt.Sprintf("%s <%s>", c.cfg.FromName, c.cfg.User)

	rawMessage := fmt.Sprintf("From: %s\r\n"+
		"To: %s\r\n"+
		"Subject: %s\r\n"+
		"MIME-Version: 1.0\r\n"+
		"Content-Type: text/html; charset=UTF-8\r\n"+
		"\r\n"+
		"%s", fromFormatted, toEmail, subject, htmlContent)

	addr := fmt.Sprintf("%s:%d", c.cfg.Host, c.cfg.Port)
	auth := smtp.PlainAuth("", c.cfg.User, c.cfg.Password, c.cfg.Host)

	// Dispatch within timeout
	done := make(chan error, 1)
	go func() {
		var client *smtp.Client
		var err error

		if c.cfg.Port == 465 {
			// Direct TLS connection
			tlsConfig := &tls.Config{
				ServerName: c.cfg.Host,
			}
			conn, dialErr := tls.DialWithDialer(&net.Dialer{Timeout: 10 * time.Second}, "tcp", addr, tlsConfig)
			if dialErr != nil {
				done <- fmt.Errorf("smtp tls dial: %w", dialErr)
				return
			}
			client, err = smtp.NewClient(conn, c.cfg.Host)
		} else {
			// Standard STARTTLS connection (e.g. port 587)
			conn, dialErr := net.DialTimeout("tcp", addr, 10*time.Second)
			if dialErr != nil {
				done <- fmt.Errorf("smtp dial: %w", dialErr)
				return
			}
			client, err = smtp.NewClient(conn, c.cfg.Host)
			if err == nil {
				tlsConfig := &tls.Config{
					ServerName: c.cfg.Host,
				}
				if ok, _ := client.Extension("STARTTLS"); ok {
					if startTLSErr := client.StartTLS(tlsConfig); startTLSErr != nil {
						_ = client.Close()
						done <- fmt.Errorf("smtp starttls: %w", startTLSErr)
						return
					}
				}
			}
		}

		if err != nil {
			done <- fmt.Errorf("smtp new client: %w", err)
			return
		}
		defer client.Close()

		if auth != nil {
			if ok, _ := client.Extension("AUTH"); ok {
				if authErr := client.Auth(auth); authErr != nil {
					done <- fmt.Errorf("smtp auth: %w", authErr)
					return
				}
			}
		}

		if err := client.Mail(c.cfg.User); err != nil {
			done <- fmt.Errorf("smtp mail from: %w", err)
			return
		}

		if err := client.Rcpt(toEmail); err != nil {
			done <- fmt.Errorf("smtp rcpt to: %w", err)
			return
		}

		w, err := client.Data()
		if err != nil {
			done <- fmt.Errorf("smtp data writer: %w", err)
			return
		}

		if _, err := w.Write([]byte(rawMessage)); err != nil {
			_ = w.Close()
			done <- fmt.Errorf("smtp write message: %w", err)
			return
		}

		if err := w.Close(); err != nil {
			done <- fmt.Errorf("smtp close writer: %w", err)
			return
		}

		_ = client.Quit()
		done <- nil
	}()

	select {
	case <-ctx.Done():
		return fmt.Errorf("smtp: dispatch context cancelled: %w", ctx.Err())
	case err := <-done:
		if err != nil {
			logger.Error("smtp: failed to dispatch email",
				zap.String("to", toEmail),
				zap.String("host", c.cfg.Host),
				zap.Error(err),
			)
			return fmt.Errorf("smtp: send mail: %w", err)
		}
	}

	logger.Info("smtp: OTP email successfully dispatched via SMTP",
		zap.String("to", toEmail),
		zap.String("host", c.cfg.Host),
	)
	return nil
}
