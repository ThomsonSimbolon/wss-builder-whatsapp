package quickreply

import (
	"errors"
	"fmt"

	"gorm.io/gorm"
)

var (
	ErrQuickReplyNotFound  = errors.New("quick reply not found")
	ErrShortcutRequired    = errors.New("shortcut is required")
	ErrMessageRequired     = errors.New("message content is required")
)

// Service manages business logic for quick replies.
type Service struct {
	repo *Repository
}

// NewService creates a new quickreply service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// List returns all quick replies.
func (s *Service) List() ([]QuickReply, error) {
	qrs, err := s.repo.FindAll()
	if err != nil {
		return nil, fmt.Errorf("quickreply.service: list: %w", err)
	}
	return qrs, nil
}

// GetByID returns a single quick reply.
func (s *Service) GetByID(id uint) (*QuickReply, error) {
	qr, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrQuickReplyNotFound
		}
		return nil, fmt.Errorf("quickreply.service: get by id: %w", err)
	}
	return qr, nil
}

// Create validates and inserts a new quick reply.
func (s *Service) Create(shortcut, message, category string) (*QuickReply, error) {
	if shortcut == "" {
		return nil, ErrShortcutRequired
	}
	if message == "" {
		return nil, ErrMessageRequired
	}
	if category == "" {
		category = "general"
	}

	qr := &QuickReply{
		Shortcut: shortcut,
		Message:  message,
		Category: category,
	}

	if err := s.repo.Create(qr); err != nil {
		return nil, fmt.Errorf("quickreply.service: create: %w", err)
	}
	return qr, nil
}

// Update validates and updates an existing quick reply.
func (s *Service) Update(id uint, shortcut, message, category string) (*QuickReply, error) {
	if shortcut == "" {
		return nil, ErrShortcutRequired
	}
	if message == "" {
		return nil, ErrMessageRequired
	}

	qr, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	qr.Shortcut = shortcut
	qr.Message = message
	qr.Category = category

	if err := s.repo.Update(qr); err != nil {
		return nil, fmt.Errorf("quickreply.service: update: %w", err)
	}
	return qr, nil
}

// Delete removes a quick reply.
func (s *Service) Delete(id uint) error {
	_, err := s.GetByID(id)
	if err != nil {
		return err
	}

	if err := s.repo.Delete(id); err != nil {
		return fmt.Errorf("quickreply.service: delete: %w", err)
	}
	return nil
}

// ListPaginated returns quick replies with pagination.
func (s *Service) ListPaginated(page, perPage int) ([]QuickReply, int64, error) {
	return s.repo.FindAllPaginated(page, perPage)
}
