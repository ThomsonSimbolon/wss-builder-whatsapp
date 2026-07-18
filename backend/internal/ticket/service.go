package ticket

import (
	"errors"
	"time"

	"gorm.io/gorm"
)

// Service orchestrates ticket business logic.
type Service struct {
	repo *Repository
}

func NewService(db *gorm.DB) *Service {
	return &Service{repo: NewRepository(db)}
}

func (s *Service) NewRepository(db *gorm.DB) *Repository {
	return NewRepository(db)
}

var (
	ErrTitleRequired   = errors.New("title is required")
	ErrPriorityInvalid = errors.New("invalid priority")
	ErrStatusInvalid   = errors.New("invalid status")
	ErrNotAssigned     = errors.New("ticket is not assigned to you")
)

// List returns paginated tickets.
func (s *Service) List(filter ListFilter) ([]Ticket, int64, error) {
	return s.repo.List(filter)
}

// GetByID returns a ticket by ID.
func (s *Service) GetByID(id uint) (*Ticket, error) {
	return s.repo.GetByID(id)
}

// Create creates a new ticket.
func (s *Service) Create(title, description, priority, category, source string, createdByID uint, createdByName string, conversationID, customerID *uint) (*Ticket, error) {
	if title == "" {
		return nil, ErrTitleRequired
	}
	if priority == "" {
		priority = PriorityMedium
	}
	if !isValidPriority(priority) {
		return nil, ErrPriorityInvalid
	}
	if category == "" {
		category = "general"
	}
	if source == "" {
		source = "manual"
	}

	ticket := &Ticket{
		Title:          title,
		Description:    description,
		Priority:       priority,
		Status:         StatusOpen,
		Category:       category,
		Source:         source,
		CreatedByID:    createdByID,
		CreatedByName:  createdByName,
		ConversationID: conversationID,
		CustomerID:     customerID,
	}

	if err := s.repo.Create(ticket); err != nil {
		return nil, err
	}
	return ticket, nil
}

// Assign assigns a ticket to an agent.
func (s *Service) Assign(id uint, agentID uint, agentName string) (*Ticket, error) {
	return s.repo.Assign(id, agentID, agentName)
}

// Resolve marks a ticket as resolved.
func (s *Service) Resolve(id uint) (*Ticket, error) {
	return s.repo.Resolve(id)
}

// Close marks a ticket as closed.
func (s *Service) Close(id uint) (*Ticket, error) {
	return s.repo.Close(id)
}

// Update updates ticket fields (priority, status, category, tags).
func (s *Service) Update(id uint, priority, status, category, tags string) (*Ticket, error) {
	t, err := s.repo.GetByID(id)
	if err != nil {
		return nil, err
	}
	if priority != "" && isValidPriority(priority) {
		t.Priority = priority
		// Recalculate SLA due date
		if sla, ok := SLAConfig[priority]; ok {
			due := time.Now().Add(sla)
			t.DueAt = &due
		}
	}
	if status != "" && isValidStatus(status) {
		t.Status = status
	}
	if category != "" {
		t.Category = category
	}
	if tags != "" {
		t.Tags = tags
	}

	if err := s.repo.Update(t); err != nil {
		return nil, err
	}
	return t, nil
}

// Delete soft-deletes a ticket.
func (s *Service) Delete(id uint) error {
	return s.repo.Delete(id)
}

// RecordFirstResponse marks the first response time for SLA tracking.
func (s *Service) RecordFirstResponse(ticketID uint) error {
	t, err := s.repo.GetByID(ticketID)
	if err != nil {
		return err
	}
	if t.FirstResponseAt != nil {
		return nil // already recorded
	}
	now := time.Now()
	t.FirstResponseAt = &now
	// Check if already breached
	if t.DueAt != nil && now.After(*t.DueAt) {
		t.SLAStatus = SLABreached
		t.SLABreachedAt = &now
	} else {
		t.SLAStatus = SLAOnTrack
	}
	return s.repo.Update(t)
}

// ListComments returns comments for a ticket.
func (s *Service) ListComments(ticketID uint, includeInternal bool) ([]TicketComment, error) {
	return s.repo.ListComments(ticketID, includeInternal)
}

// CreateComment creates a comment.
func (s *Service) CreateComment(ticketID uint, authorID uint, authorName string, content string, isInternal bool) (*TicketComment, error) {
	comment := &TicketComment{
		TicketID:   ticketID,
		AuthorID:   authorID,
		AuthorName: authorName,
		Content:    content,
		IsInternal: isInternal,
	}
	if err := s.repo.CreateComment(comment); err != nil {
		return nil, err
	}
	return comment, nil
}

// DeleteComment deletes a comment.
func (s *Service) DeleteComment(commentID uint) error {
	return s.repo.DeleteComment(commentID)
}

// GetStats returns ticket statistics.
func (s *Service) GetStats() (*Stats, error) {
	return s.repo.GetStats()
}

// isValidPriority checks if a priority value is valid.
func isValidPriority(p string) bool {
	switch p {
	case PriorityLow, PriorityMedium, PriorityHigh, PriorityUrgent:
		return true
	}
	return false
}

// isValidStatus checks if a status value is valid.
func isValidStatus(s string) bool {
	switch s {
	case StatusOpen, StatusInProgress, StatusResolved, StatusClosed:
		return true
	}
	return false
}
