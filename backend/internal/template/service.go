package template

import (
	"errors"
	"fmt"

	"gorm.io/gorm"
)

var (
	ErrTemplateNotFound = errors.New("message template not found")
	ErrNameRequired     = errors.New("template name is required")
	ErrContentRequired  = errors.New("template content is required")
)

// Service manages business logic for templates.
type Service struct {
	repo *Repository
}

// NewService creates a new template service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// List returns all templates.
func (s *Service) List() ([]MessageTemplate, error) {
	templates, err := s.repo.FindAll()
	if err != nil {
		return nil, fmt.Errorf("template.service: list: %w", err)
	}
	return templates, nil
}

// GetByID returns a single template.
func (s *Service) GetByID(id uint) (*MessageTemplate, error) {
	t, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTemplateNotFound
		}
		return nil, fmt.Errorf("template.service: get by id: %w", err)
	}
	return t, nil
}

// Create validates and inserts a new template.
func (s *Service) Create(name, content, category string) (*MessageTemplate, error) {
	if name == "" {
		return nil, ErrNameRequired
	}
	if content == "" {
		return nil, ErrContentRequired
	}
	if category == "" {
		category = "marketing"
	}

	t := &MessageTemplate{
		Name:     name,
		Content:  content,
		Category: category,
	}

	if err := s.repo.Create(t); err != nil {
		return nil, fmt.Errorf("template.service: create: %w", err)
	}
	return t, nil
}

// Update validates and updates an existing template.
func (s *Service) Update(id uint, name, content, category string) (*MessageTemplate, error) {
	if name == "" {
		return nil, ErrNameRequired
	}
	if content == "" {
		return nil, ErrContentRequired
	}

	t, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	t.Name = name
	t.Content = content
	t.Category = category

	if err := s.repo.Update(t); err != nil {
		return nil, fmt.Errorf("template.service: update: %w", err)
	}
	return t, nil
}

// Delete removes a template.
func (s *Service) Delete(id uint) error {
	_, err := s.GetByID(id)
	if err != nil {
		return err
	}

	if err := s.repo.Delete(id); err != nil {
		return fmt.Errorf("template.service: delete: %w", err)
	}
	return nil
}
