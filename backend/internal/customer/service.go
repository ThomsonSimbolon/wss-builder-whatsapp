package customer

import (
	"errors"
	"fmt"

	"gorm.io/gorm"
)

// Service contains business logic for customer management.
type Service struct {
	repo *Repository
}

// NewService creates a new customer service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

type CreateCustomerInput struct {
	ContactID    uint
	AssignedCSID *uint
	Notes        string
}

type UpdateCustomerInput struct {
	AssignedCSID *uint
	Notes        *string
}

func (s *Service) List(params ListParams) ([]Customer, int64, error) {
	return s.repo.List(params)
}

func (s *Service) GetByID(id uint) (*Customer, error) {
	c, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("customer.service: get: %w", err)
	}
	return c, nil
}

func (s *Service) Create(input CreateCustomerInput) (*Customer, error) {
	// Check if customer already exists for this contact
	existing, err := s.repo.FindByContactID(input.ContactID)
	if err == nil {
		return existing, nil // Return existing rather than error
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, fmt.Errorf("customer.service: create: check existing: %w", err)
	}

	c := &Customer{
		ContactID:    input.ContactID,
		AssignedCSID: input.AssignedCSID,
		Notes:        input.Notes,
	}

	if err := s.repo.Create(c); err != nil {
		return nil, fmt.Errorf("customer.service: create: %w", err)
	}

	// Link any existing unlinked conversations for this contact
	_ = s.repo.LinkConversations(c.ContactID, c.ID)

	return c, nil
}

func (s *Service) Update(id uint, input UpdateCustomerInput) (*Customer, error) {
	c, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("customer.service: update: %w", err)
	}

	if input.AssignedCSID != nil {
		c.AssignedCSID = input.AssignedCSID
	}
	if input.Notes != nil {
		c.Notes = *input.Notes
	}

	if err := s.repo.Update(c); err != nil {
		return nil, fmt.Errorf("customer.service: update: %w", err)
	}
	return c, nil
}

var ErrNotFound = errors.New("customer not found")

// GetTimeline returns a unified chronological timeline of all events for a customer.
func (s *Service) GetTimeline(customerID uint) ([]TimelineEvent, error) {
	return s.repo.GetTimelineEvents(customerID)
}
