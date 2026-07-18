package team

import (
	"fmt"

	"github.com/wss-builder/backend/internal/user"
	"gorm.io/gorm"
)

// Repository handles database operations for the team domain.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new team repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// FindAll retrieves all teams, preloading their members.
func (r *Repository) FindAll() ([]Team, error) {
	var teams []Team
	if err := r.db.Preload("Members").Find(&teams).Error; err != nil {
		return nil, fmt.Errorf("team.repository: find all: %w", err)
	}
	return teams, nil
}

// FindByID retrieves a team by its primary key, preloading members.
func (r *Repository) FindByID(id uint) (*Team, error) {
	var t Team
	if err := r.db.Preload("Members").First(&t, id).Error; err != nil {
		return nil, fmt.Errorf("team.repository: find by id: %w", err)
	}
	return &t, nil
}

// Create inserts a new team record.
func (r *Repository) Create(t *Team) error {
	if err := r.db.Create(t).Error; err != nil {
		return fmt.Errorf("team.repository: create: %w", err)
	}
	return nil
}

// Update updates a team record's name and description.
func (r *Repository) Update(t *Team) error {
	if err := r.db.Save(t).Error; err != nil {
		return fmt.Errorf("team.repository: update: %w", err)
	}
	return nil
}

// Delete soft-deletes a team record. It also removes the team relation from its members.
func (r *Repository) Delete(id uint) error {
	tx := r.db.Begin()
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	// 1. Remove TeamID from all users belonging to this team
	if err := tx.Model(&user.User{}).Where("team_id = ?", id).Update("team_id", nil).Error; err != nil {
		tx.Rollback()
		return fmt.Errorf("team.repository: delete (clear users association): %w", err)
	}

	// 2. Delete the team record
	if err := tx.Delete(&Team{}, id).Error; err != nil {
		tx.Rollback()
		return fmt.Errorf("team.repository: delete team: %w", err)
	}

	return tx.Commit().Error
}

// AddMember adds a user to a team.
func (r *Repository) AddMember(teamID uint, userID uint) error {
	if err := r.db.Model(&user.User{}).Where("id = ?", userID).Update("team_id", teamID).Error; err != nil {
		return fmt.Errorf("team.repository: add member: %w", err)
	}
	return nil
}

// RemoveMember removes a user from their current team.
func (r *Repository) RemoveMember(userID uint) error {
	if err := r.db.Model(&user.User{}).Where("id = ?", userID).Update("team_id", nil).Error; err != nil {
		return fmt.Errorf("team.repository: remove member: %w", err)
	}
	return nil
}

// FindNotesByHRD retrieves all HRD notes created by a specific HRD user.
func (r *Repository) FindNotesByHRD(hrdUserID uint) ([]HRDNote, error) {
	var notes []HRDNote
	if err := r.db.Where("hrd_user_id = ?", hrdUserID).Order("created_at desc").Find(&notes).Error; err != nil {
		return nil, fmt.Errorf("team.repository: find notes by hrd: %w", err)
	}
	return notes, nil
}

// CreateNote saves a new HRDNote record.
func (r *Repository) CreateNote(note *HRDNote) error {
	if err := r.db.Create(note).Error; err != nil {
		return fmt.Errorf("team.repository: create note: %w", err)
	}
	return nil
}

// DeleteNote deletes an HRDNote record by ID if it belongs to the given HRD user.
func (r *Repository) DeleteNote(id uint, hrdUserID uint) error {
	var n HRDNote
	if err := r.db.First(&n, id).Error; err != nil {
		return fmt.Errorf("team.repository: find note for delete: %w", err)
	}
	if n.HRDUserID != hrdUserID {
		return fmt.Errorf("team.repository: delete note: unauthorized")
	}
	if err := r.db.Delete(&n).Error; err != nil {
		return fmt.Errorf("team.repository: delete note: %w", err)
	}
	return nil
}

