package contact

import (
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"strings"

	"github.com/xuri/excelize/v2"
	"gorm.io/gorm"
)

// OutboundMessageSender defines the interface for queuing outbound messages via inbox and asynq.
type OutboundMessageSender interface {
	SendManualMessage(ctx context.Context, senderID uint, deviceID uint, contactID uint, waID string, text string) error
}

// Service contains business logic for contact management.
type Service struct {
	repo           *Repository
	outboundSender OutboundMessageSender
}

// NewService creates a new contact service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// SetOutboundSender injects the outbound sender dependency.
func (s *Service) SetOutboundSender(sender OutboundMessageSender) {
	s.outboundSender = sender
}

// ─── DTOs ─────────────────────────────────────────────────────────────────────

type CreateContactInput struct {
	Name          string
	Phone         string
	Email         string
	Notes         string
	Source        string
	CreatedByID   *uint
	Tags          string
	IsBlacklisted bool
	IsFavorite    bool
}

type UpdateContactInput struct {
	Name          *string
	Phone         *string
	Email         *string
	Notes         *string
	Tags          *string
	IsBlacklisted *bool
	IsFavorite    *bool
}

type ImportResult struct {
	Total    int      `json:"total"`
	Imported int      `json:"imported"`
	Skipped  int      `json:"skipped"`
	Errors   []string `json:"errors,omitempty"`
}

// ─── Service methods ──────────────────────────────────────────────────────────

func (s *Service) List(params ListParams) ([]Contact, int64, error) {
	return s.repo.List(params)
}

func (s *Service) GetByID(id uint) (*Contact, error) {
	c, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("contact.service: get: %w", err)
	}
	return c, nil
}

func (s *Service) Create(input CreateContactInput) (*Contact, error) {
	phone := normalizePhone(input.Phone)

	exists, err := s.repo.PhoneExists(phone, 0)
	if err != nil {
		return nil, fmt.Errorf("contact.service: create: %w", err)
	}
	if exists {
		return nil, ErrPhoneTaken
	}

	src := input.Source
	if src == "" {
		src = SourceManual
	}

	c := &Contact{
		Name:          input.Name,
		Phone:         phone,
		Email:         input.Email,
		Notes:         input.Notes,
		Source:        src,
		CreatedByID:   input.CreatedByID,
		Tags:          input.Tags,
		IsBlacklisted: input.IsBlacklisted,
		IsFavorite:    input.IsFavorite,
	}

	if err := s.repo.Create(c); err != nil {
		return nil, fmt.Errorf("contact.service: create: %w", err)
	}
	return c, nil
}

func (s *Service) Update(id uint, input UpdateContactInput) (*Contact, error) {
	c, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("contact.service: update: find: %w", err)
	}

	if input.Phone != nil {
		phone := normalizePhone(*input.Phone)
		if phone != c.Phone {
			exists, err := s.repo.PhoneExists(phone, id)
			if err != nil {
				return nil, fmt.Errorf("contact.service: update: check phone: %w", err)
			}
			if exists {
				return nil, ErrPhoneTaken
			}
			c.Phone = phone
		}
	}
	if input.Name != nil {
		c.Name = *input.Name
	}
	if input.Email != nil {
		c.Email = *input.Email
	}
	if input.Notes != nil {
		c.Notes = *input.Notes
	}
	if input.Tags != nil {
		c.Tags = *input.Tags
	}
	if input.IsBlacklisted != nil {
		c.IsBlacklisted = *input.IsBlacklisted
	}
	if input.IsFavorite != nil {
		c.IsFavorite = *input.IsFavorite
	}

	if err := s.repo.Update(c); err != nil {
		return nil, fmt.Errorf("contact.service: update: %w", err)
	}
	return c, nil
}

func (s *Service) Delete(id uint) error {
	_, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrNotFound
		}
		return fmt.Errorf("contact.service: delete: %w", err)
	}
	if err := s.repo.SoftDelete(id); err != nil {
		return fmt.Errorf("contact.service: delete: %w", err)
	}
	return nil
}

// ImportCSV parses an uploaded CSV file and bulk-inserts contacts.
// Expected CSV columns: name, phone, email (optional), notes (optional).
func (s *Service) ImportCSV(file multipart.File, creatorID uint) (*ImportResult, error) {
	reader := csv.NewReader(file)
	reader.TrimLeadingSpace = true

	// Read header row
	headers, err := reader.Read()
	if err != nil {
		return nil, fmt.Errorf("contact.service: read csv header: %w", err)
	}
	headerMap := buildHeaderMap(headers)

	result := &ImportResult{}

	for {
		row, err := reader.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			result.Errors = append(result.Errors, fmt.Sprintf("row %d: parse error: %v", result.Total+2, err))
			result.Skipped++
			result.Total++
			continue
		}
		result.Total++

		name := getField(row, headerMap, "name")
		phone := getField(row, headerMap, "phone")

		if name == "" || phone == "" {
			result.Errors = append(result.Errors, fmt.Sprintf("row %d: name and phone are required", result.Total+1))
			result.Skipped++
			continue
		}

		_, err = s.Create(CreateContactInput{
			Name:        name,
			Phone:       phone,
			Email:       getField(row, headerMap, "email"),
			Notes:       getField(row, headerMap, "notes"),
			Source:      SourceImportCSV,
			CreatedByID: &creatorID,
		})
		if err != nil {
			if errors.Is(err, ErrPhoneTaken) {
				result.Errors = append(result.Errors, fmt.Sprintf("row %d: phone %s already exists", result.Total+1, phone))
				result.Skipped++
				continue
			}
			return nil, fmt.Errorf("contact.service: import csv: row %d: %w", result.Total+1, err)
		}
		result.Imported++
	}

	return result, nil
}

// ImportExcel parses an uploaded Excel (.xlsx) file and bulk-inserts contacts.
// Expected columns in the first sheet: name, phone, email (optional), notes (optional).
func (s *Service) ImportExcel(file multipart.File, creatorID uint) (*ImportResult, error) {
	f, err := excelize.OpenReader(file)
	if err != nil {
		return nil, fmt.Errorf("contact.service: open excel: %w", err)
	}
	defer f.Close()

	sheets := f.GetSheetList()
	if len(sheets) == 0 {
		return nil, fmt.Errorf("contact.service: excel file has no sheets")
	}

	rows, err := f.GetRows(sheets[0])
	if err != nil {
		return nil, fmt.Errorf("contact.service: read excel rows: %w", err)
	}

	if len(rows) < 2 {
		return &ImportResult{}, nil
	}

	headerMap := buildHeaderMap(rows[0])
	result := &ImportResult{}

	for i, row := range rows[1:] {
		result.Total++
		name := getField(row, headerMap, "name")
		phone := getField(row, headerMap, "phone")

		if name == "" || phone == "" {
			result.Errors = append(result.Errors, fmt.Sprintf("row %d: name and phone are required", i+2))
			result.Skipped++
			continue
		}

		_, err = s.Create(CreateContactInput{
			Name:        name,
			Phone:       phone,
			Email:       getField(row, headerMap, "email"),
			Notes:       getField(row, headerMap, "notes"),
			Source:      SourceImportExcel,
			CreatedByID: &creatorID,
		})
		if err != nil {
			if errors.Is(err, ErrPhoneTaken) {
				result.Errors = append(result.Errors, fmt.Sprintf("row %d: phone %s already exists", i+2, phone))
				result.Skipped++
				continue
			}
			return nil, fmt.Errorf("contact.service: import excel: row %d: %w", i+2, err)
		}
		result.Imported++
	}

	return result, nil
}

// ExportCSV returns all contacts as a CSV byte slice.
func (s *Service) ExportCSV() ([]byte, error) {
	contacts, _, err := s.repo.List(ListParams{Page: 1, PerPage: 100000})
	if err != nil {
		return nil, fmt.Errorf("contact.service: export csv: list: %w", err)
	}

	var buf strings.Builder
	w := csv.NewWriter(&buf)

	_ = w.Write([]string{"id", "name", "phone", "email", "notes", "source", "created_at"})
	for _, c := range contacts {
		_ = w.Write([]string{
			fmt.Sprintf("%d", c.ID),
			c.Name,
			c.Phone,
			c.Email,
			c.Notes,
			c.Source,
			c.CreatedAt.Format("2006-01-02"),
		})
	}
	w.Flush()

	if err := w.Error(); err != nil {
		return nil, fmt.Errorf("contact.service: export csv: write: %w", err)
	}

	return []byte(buf.String()), nil
}

// FindOrCreateByPhone finds an existing contact by phone or creates a new one.
// Used when an inbound message arrives from an unknown number.
//
// Race-condition safety: multiple Asynq worker goroutines may simultaneously
// process messages from the same new sender. Both would see "not found" on the
// initial lookup and both try to INSERT. The unique index on phone prevents
// a true duplicate, but the losing goroutine gets MySQL error 1062. We catch
// that error and re-fetch the record the winning goroutine just created.
func (s *Service) FindOrCreateByPhone(phone, name string) (*Contact, error) {
	phone = normalizePhone(phone)

	// Fast path: contact already exists.
	c, err := s.repo.FindByPhone(phone)
	if err == nil {
		return c, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, fmt.Errorf("contact.service: find or create: %w", err)
	}

	if name == "" {
		name = phone
	}

	// Try to create. If another goroutine beats us (race condition), we'll get
	// ErrPhoneTaken (from PhoneExists check) or a raw MySQL 1062 duplicate-key
	// error (if both goroutines passed the PhoneExists check simultaneously).
	// In both cases, re-fetch the row the winning goroutine created.
	c, createErr := s.Create(CreateContactInput{
		Name:   name,
		Phone:  phone,
		Source: SourceWhatsApp,
	})
	if createErr != nil {
		if errors.Is(createErr, ErrPhoneTaken) || isDuplicateKeyError(createErr) {
			// Another goroutine inserted first — fetch what it created.
			c, findErr := s.repo.FindByPhone(phone)
			if findErr != nil {
				return nil, fmt.Errorf("contact.service: find or create: re-fetch after race: %w", findErr)
			}
			return c, nil
		}
		return nil, fmt.Errorf("contact.service: find or create: %w", createErr)
	}
	return c, nil
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

// normalizePhone ensures a phone number starts with +.
func normalizePhone(phone string) string {
	phone = strings.TrimSpace(phone)
	if !strings.HasPrefix(phone, "+") {
		phone = "+" + phone
	}
	return phone
}

func buildHeaderMap(headers []string) map[string]int {
	m := make(map[string]int, len(headers))
	for i, h := range headers {
		m[strings.ToLower(strings.TrimSpace(h))] = i
	}
	return m
}

func getField(row []string, headerMap map[string]int, field string) string {
	idx, ok := headerMap[field]
	if !ok || idx >= len(row) {
		return ""
	}
	return strings.TrimSpace(row[idx])
}

// SendManualTemplateMessage sends a single message to a contact using a template.
func (s *Service) SendManualTemplateMessage(ctx context.Context, senderID uint, contactID uint, deviceID uint, templateID uint) error {
	// 1. Get contact
	c, err := s.repo.FindByID(contactID)
	if err != nil {
		return fmt.Errorf("contact.service: send manual template msg: find contact: %w", err)
	}

	// 2. Get template content
	content, err := s.repo.FindTemplateByID(templateID)
	if err != nil {
		return fmt.Errorf("contact.service: send manual template msg: find template: %w", err)
	}

	// 3. Interpolate variables (e.g. {{name}})
	rendered := strings.ReplaceAll(content, "{{name}}", c.Name)

	// 4. Keep only digits from phone number and build WhatsApp JID
	var cleanPhone strings.Builder
	for _, r := range c.Phone {
		if r >= '0' && r <= '9' {
			cleanPhone.WriteRune(r)
		}
	}
	waID := cleanPhone.String() + "@s.whatsapp.net"

	// 5. Send via OutboundMessageSender (inbox + asynq)
	if s.outboundSender == nil {
		return errors.New("contact.service: outbound message sender is not configured")
	}

	return s.outboundSender.SendManualMessage(ctx, senderID, deviceID, contactID, waID, rendered)
}

// GetRecipients returns a list of contacts filtered by tag, favorites, or specific IDs for campaign targeting.
func (s *Service) GetRecipients(tag string, favoriteOnly bool, ids []uint) ([]Contact, error) {
	if len(ids) > 0 {
		return s.repo.FindByIDs(ids)
	}
	return s.repo.FindRecipients(tag, favoriteOnly)
}


// ─── Sentinel errors ──────────────────────────────────────────────────────────

var ErrNotFound   = errors.New("contact not found")
var ErrPhoneTaken = errors.New("phone number is already registered")

// isDuplicateKeyError reports whether err contains a MySQL duplicate-key (1062) error.
// This guards against the race condition in FindOrCreateByPhone where two goroutines
// simultaneously attempt to INSERT the same phone number.
func isDuplicateKeyError(err error) bool {
	return err != nil && strings.Contains(err.Error(), "1062")
}
