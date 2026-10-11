package customer

import (
	"fmt"
	"sort"
	"time"

	"gorm.io/gorm"
)

// Repository handles database operations for the customer domain.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new customer repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

type ListParams struct {
	Page         int
	PerPage      int
	AssignedCSID *uint
}

func (r *Repository) List(params ListParams) ([]Customer, int64, error) {
	q := r.db.Model(&Customer{}).Preload("Contact").Preload("AssignedCS")

	if params.AssignedCSID != nil {
		q = q.Where("assigned_cs_id = ?", *params.AssignedCSID)
	}

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, fmt.Errorf("customer.repository: list count: %w", err)
	}

	offset := (params.Page - 1) * params.PerPage
	var customers []Customer
	if err := q.Offset(offset).Limit(params.PerPage).Order("created_at DESC").Find(&customers).Error; err != nil {
		return nil, 0, fmt.Errorf("customer.repository: list: %w", err)
	}

	return customers, total, nil
}

func (r *Repository) FindByID(id uint) (*Customer, error) {
	var c Customer
	if err := r.db.Preload("Contact").Preload("AssignedCS").First(&c, id).Error; err != nil {
		return nil, fmt.Errorf("customer.repository: find by id: %w", err)
	}
	return &c, nil
}

func (r *Repository) FindByContactID(contactID uint) (*Customer, error) {
	var c Customer
	if err := r.db.Where("contact_id = ?", contactID).First(&c).Error; err != nil {
		return nil, fmt.Errorf("customer.repository: find by contact id: %w", err)
	}
	return &c, nil
}

func (r *Repository) Create(c *Customer) error {
	if err := r.db.Create(c).Error; err != nil {
		return fmt.Errorf("customer.repository: create: %w", err)
	}
	return nil
}

func (r *Repository) Update(c *Customer) error {
	if err := r.db.Save(c).Error; err != nil {
		return fmt.Errorf("customer.repository: update: %w", err)
	}
	return nil
}

// GetTimelineEvents returns a unified chronological timeline of all events for a customer.
func (r *Repository) GetTimelineEvents(customerID uint) ([]TimelineEvent, error) {
	var events []TimelineEvent

	// 1. Get conversations for this customer
	type convRow struct {
		ID          uint
		Status      string
		ContactName string
		ActorName   string
		CreatedAt   time.Time
	}
	var convs []convRow
	err := r.db.Raw(`
		SELECT
			c.id,
			c.status,
			COALESCE(ct.name, 'Unknown') as contact_name,
			COALESCE(u.name, '') as actor_name,
			c.created_at
		FROM conversations c
		LEFT JOIN contacts ct ON ct.id = c.contact_id
		LEFT JOIN users u ON u.id = c.assigned_to
		WHERE c.customer_id = ? OR c.contact_id = (SELECT contact_id FROM customers WHERE id = ? AND deleted_at IS NULL)
		ORDER BY c.created_at DESC
	`, customerID, customerID).Scan(&convs).Error
	if err != nil {
		return nil, fmt.Errorf("customer.repository: get timeline convs: %w", err)
	}
	for _, c := range convs {
		events = append(events, TimelineEvent{
			Type:        "conversation",
			ID:          c.ID,
			Title:       "Chat Started",
			Description: c.ContactName + " — " + c.Status,
			Status:      c.Status,
			Actor:       c.ActorName,
			CreatedAt:   c.CreatedAt,
		})
	}

	// 2. Get tickets for this customer
	type ticketRow struct {
		ID          uint
		Title       string
		Description string
		Status      string
		ActorName   string
		CreatedAt   time.Time
	}
	var tickets []ticketRow
	err = r.db.Raw(`
		SELECT
			t.id,
			t.title,
			t.description,
			t.status,
			COALESCE(u.name, t.created_by_name, '') as actor_name,
			t.created_at
		FROM tickets t
		LEFT JOIN users u ON u.id = COALESCE(t.assigned_to, t.created_by_id)
		WHERE t.customer_id = ?
		ORDER BY t.created_at DESC
	`, customerID).Scan(&tickets).Error
	if err != nil {
		return nil, fmt.Errorf("customer.repository: get timeline tickets: %w", err)
	}
	for _, t := range tickets {
		events = append(events, TimelineEvent{
			Type:        "ticket",
			ID:          t.ID,
			Title:       t.Title,
			Description: t.Description,
			Status:      t.Status,
			Actor:       t.ActorName,
			CreatedAt:   t.CreatedAt,
		})
	}

	// 3. Get messages for all conversations of this customer
	type msgRow struct {
		ID             uint
		Body           string
		Direction      string
		IsInternalNote bool
		ActorName      string
		CreatedAt      time.Time
	}
	var msgs []msgRow
	err = r.db.Raw(`
		SELECT
			m.id,
			m.body,
			m.direction,
			m.is_internal_note,
			COALESCE(u.name, 'Customer') as actor_name,
			m.created_at
		FROM messages m
		JOIN conversations c ON c.id = m.conversation_id
		LEFT JOIN users u ON u.id = m.sender_id
		WHERE c.customer_id = ? OR c.contact_id = (SELECT contact_id FROM customers WHERE id = ? AND deleted_at IS NULL)
		ORDER BY m.created_at DESC
	`, customerID, customerID).Scan(&msgs).Error
	if err != nil {
		return nil, fmt.Errorf("customer.repository: get timeline messages: %w", err)
	}
	for _, m := range msgs {
		title := "Pesan Terkirim"
		status := m.Direction
		if m.Direction == "inbound" {
			title = "Pesan Masuk"
			status = "inbound"
		} else if m.IsInternalNote {
			title = "Catatan Internal"
			status = "internal"
		}

		events = append(events, TimelineEvent{
			Type:        "message",
			ID:          m.ID,
			Title:       title,
			Description: m.Body,
			Status:      status,
			Actor:       m.ActorName,
			CreatedAt:   m.CreatedAt,
		})
	}

	// Sort by created_at descending (newest first)
	sort.Slice(events, func(i, j int) bool {
		return events[i].CreatedAt.After(events[j].CreatedAt)
	})

	return events, nil
}

// LinkConversations updates existing conversations for this contact to point to the customer ID.
func (r *Repository) LinkConversations(contactID uint, customerID uint) error {
	return r.db.Table("conversations").
		Where("contact_id = ? AND (customer_id IS NULL OR customer_id = 0)", contactID).
		Update("customer_id", customerID).Error
}
