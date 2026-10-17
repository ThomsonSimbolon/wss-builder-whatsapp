package mail

import (
	"testing"
)

func TestSMTPClient_Configuration(t *testing.T) {
	cfg := SMTPConfig{
		Host:     "smtp.gmail.com",
		Port:     587,
		User:     "user@gmail.com",
		Password: "abcd efgh ijkl mnop",
		FromName: "TECH WSS",
	}

	client := NewSMTPClient(cfg)

	// Verify that password has spaces stripped
	if client.cfg.Password != "abcdefghijklmnop" {
		t.Fatalf("expected password spaces to be stripped, got: %s", client.cfg.Password)
	}

	if !client.IsConfigured() {
		t.Fatal("expected client to be configured")
	}

	// Verify client satisfies Mailer interface
	var _ Mailer = client
}
