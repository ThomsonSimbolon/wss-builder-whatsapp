package ticket

import (
	"errors"
	"time"

	"gorm.io/gorm"
)

// Repository handles DB operations for tickets.
type Repository struct {
	DB *gorm.DB
}

func NewRepository(db *gorm.DB) *Repository {
	return &Repository{DB: db}
}

// Common errors
var (
	ErrTicketNotFound  = errors.New("ticket not found")
	ErrCommentNotFound = errors.New("comment not found")
)

// ListFilter holds filter parameters for listing tickets.
type ListFilter struct {
	Page         int
	PerPage      int
	Status       string
	Priority     string
	AssignedTo   *uint
	CreatedByID  *uint
	Category     string
	Search       string // searches title and description
}

// List returns paginated tickets matching the filter.
func (r *Repository) List(filter ListFilter) ([]Ticket, int64, error) {
	var tickets []Ticket
	var total int64

	query := r.DB.Model(&Ticket{})

	if filter.Status != "" {
		query = query.Where("status = ?", filter.Status)
	}
	if filter.Priority != "" {
		query = query.Where("priority = ?", filter.Priority)
	}
	if filter.AssignedTo != nil {
		query = query.Where("assigned_to = ?", *filter.AssignedTo)
	}
	if filter.CreatedByID != nil {
		query = query.Where("created_by_id = ?", *filter.CreatedByID)
	}
	if filter.Category != "" {
		query = query.Where("category = ?", filter.Category)
	}
	if filter.Search != "" {
		query = query.Where("title LIKE ? OR description LIKE ?", "%"+filter.Search+"%", "%"+filter.Search+"%")
	}

	// Count total
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	// Paginate
	offset := (filter.Page - 1) * filter.PerPage
	if err := query.Order("created_at DESC").Offset(offset).Limit(filter.PerPage).Find(&tickets).Error; err != nil {
		return nil, 0, err
	}

	return tickets, total, nil
}

// GetByID returns a ticket by ID.
func (r *Repository) GetByID(id uint) (*Ticket, error) {
	var t Ticket
	if err := r.DB.First(&t, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTicketNotFound
		}
		return nil, err
	}
	return &t, nil
}

// Create creates a new ticket.
func (r *Repository) Create(t *Ticket) error {
	// Calculate due_at based on SLA
	if sla, ok := SLAConfig[t.Priority]; ok {
		due := time.Now().Add(sla)
		t.DueAt = &due
	}
	t.SLAStatus = SLAOnTrack
	return r.DB.Create(t).Error
}

// Update updates a ticket.
func (r *Repository) Update(t *Ticket) error {
	return r.DB.Save(t).Error
}

// Delete soft-deletes a ticket.
func (r *Repository) Delete(id uint) error {
	return r.DB.Delete(&Ticket{}, id).Error
}

// Assign assigns a ticket to a CS agent and sets status to in_progress.
func (r *Repository) Assign(id uint, agentID uint, agentName string) (*Ticket, error) {
	t, err := r.GetByID(id)
	if err != nil {
		return nil, err
	}
	t.AssignedTo = &agentID
	t.AssignedToName = agentName
	if t.Status == StatusOpen {
		t.Status = StatusInProgress
	}
	if err := r.DB.Save(t).Error; err != nil {
		return nil, err
	}
	return t, nil
}

// Resolve marks a ticket as resolved and records SLA metrics.
func (r *Repository) Resolve(id uint) (*Ticket, error) {
	t, err := r.GetByID(id)
	if err != nil {
		return nil, err
	}
	now := time.Now()
	t.ResolvedAt = &now
	t.Status = StatusResolved

	// Check SLA: was first response made before SLA breach?
	if t.FirstResponseAt != nil && t.DueAt != nil {
		if t.FirstResponseAt.Before(*t.DueAt) || t.FirstResponseAt.Equal(*t.DueAt) {
			t.SLAStatus = SLAOnTrack
		} else {
			t.SLAStatus = SLABreached
			t.SLABreachedAt = t.FirstResponseAt
		}
	}

	if err := r.DB.Save(t).Error; err != nil {
		return nil, err
	}
	return t, nil
}

// Close marks a ticket as closed (admin only).
func (r *Repository) Close(id uint) (*Ticket, error) {
	t, err := r.GetByID(id)
	if err != nil {
		return nil, err
	}
	t.Status = StatusClosed
	if err := r.DB.Save(t).Error; err != nil {
		return nil, err
	}
	return t, nil
}

// UpdateSLACheck checks and updates SLA status for all open tickets.
func (r *Repository) UpdateSLACheck() error {
	now := time.Now()
	return r.DB.Model(&Ticket{}).
		Where("status IN ? AND sla_status = ? AND due_at < ?", []string{StatusOpen, StatusInProgress}, SLAOnTrack, now).
		Updates(map[string]interface{}{
			"sla_status":       SLABreached,
			"sla_breached_at": now,
		}).Error
}

// ─── Comments ──────────────────────────────────────────────────────────────────

// ListComments returns all comments for a ticket (optionally filtered by is_internal).
func (r *Repository) ListComments(ticketID uint, includeInternal bool) ([]TicketComment, error) {
	var comments []TicketComment
	query := r.DB.Where("ticket_id = ?", ticketID)
	if !includeInternal {
		query = query.Where("is_internal = ?", false)
	}
	if err := query.Order("created_at ASC").Find(&comments).Error; err != nil {
		return nil, err
	}
	return comments, nil
}

// CreateComment creates a comment.
func (r *Repository) CreateComment(c *TicketComment) error {
	return r.DB.Create(c).Error
}

// DeleteComment deletes a comment.
func (r *Repository) DeleteComment(id uint) error {
	result := r.DB.Delete(&TicketComment{}, id)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrCommentNotFound
	}
	return nil
}

// ─── Stats ─────────────────────────────────────────────────────────────────────

// Stats holds aggregate ticket statistics.
type Stats struct {
	Total       int64 `json:"total"`
	Open        int64 `json:"open"`
	InProgress  int64 `json:"in_progress"`
	Resolved    int64 `json:"resolved"`
	Closed      int64 `json:"closed"`
	SLAOnTrack  int64 `json:"sla_on_track"`
	SLAAtRisk   int64 `json:"sla_at_risk"`
	SLABreached int64 `json:"sla_breached"`
}

func (r *Repository) GetStats() (*Stats, error) {
	var s Stats
	db := r.DB.Model(&Ticket{})

	if err := db.Count(&s.Total).Error; err != nil {
		return nil, err
	}

	if err := db.Where("status = ?", StatusOpen).Count(&s.Open).Error; err != nil {
		return nil, err
	}
	if err := db.Where("status = ?", StatusInProgress).Count(&s.InProgress).Error; err != nil {
		return nil, err
	}
	if err := db.Where("status = ?", StatusResolved).Count(&s.Resolved).Error; err != nil {
		return nil, err
	}
	if err := db.Where("status = ?", StatusClosed).Count(&s.Closed).Error; err != nil {
		return nil, err
	}
	if err := db.Where("sla_status = ?", SLAOnTrack).Count(&s.SLAOnTrack).Error; err != nil {
		return nil, err
	}
	if err := db.Where("sla_status = ?", SLAAtRisk).Count(&s.SLAAtRisk).Error; err != nil {
		return nil, err
	}
	if err := db.Where("sla_status = ?", SLABreached).Count(&s.SLABreached).Error; err != nil {
		return nil, err
	}

	return &s, nil
}
