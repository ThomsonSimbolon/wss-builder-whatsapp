package mail

import "context"

// Mailer defines the contract for dispatching transactional emails (e.g. OTP, alerts, notifications).
type Mailer interface {
	SendOTPEmail(ctx context.Context, toEmail, otpCode string) error
	IsConfigured() bool
}
