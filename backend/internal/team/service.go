package team

import (
	"errors"
	"fmt"

	"github.com/wss-builder/backend/internal/user"
	"gorm.io/gorm"
)

var (
	ErrTeamNotFound      = errors.New("team not found")
	ErrUserNotFound      = errors.New("user not found")
	ErrUserInactive      = errors.New("cannot add inactive user to team")
	ErrTeamNameRequired  = errors.New("team name is required")
)

// Service contains business logic for the team domain.
type Service struct {
	repo     *Repository
	userRepo *user.Repository
}

// NewService creates a new team service.
func NewService(repo *Repository, userRepo *user.Repository) *Service {
	return &Service{
		repo:     repo,
		userRepo: userRepo,
	}
}

// List retrieves all teams.
func (s *Service) List() ([]Team, error) {
	teams, err := s.repo.FindAll()
	if err != nil {
		return nil, fmt.Errorf("team.service: list: %w", err)
	}
	return teams, nil
}

// GetByID retrieves a single team by its ID.
func (s *Service) GetByID(id uint) (*Team, error) {
	t, err := s.repo.FindByID(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrTeamNotFound
		}
		return nil, fmt.Errorf("team.service: get by id: %w", err)
	}
	return t, nil
}

// Create validates and creates a new team.
func (s *Service) Create(name, description string) (*Team, error) {
	if name == "" {
		return nil, ErrTeamNameRequired
	}

	t := &Team{
		Name:        name,
		Description: description,
	}

	if err := s.repo.Create(t); err != nil {
		return nil, fmt.Errorf("team.service: create: %w", err)
	}

	return t, nil
}

// Update updates the name and description of a team.
func (s *Service) Update(id uint, name, description string) (*Team, error) {
	if name == "" {
		return nil, ErrTeamNameRequired
	}

	t, err := s.GetByID(id)
	if err != nil {
		return nil, err
	}

	t.Name = name
	t.Description = description

	if err := s.repo.Update(t); err != nil {
		return nil, fmt.Errorf("team.service: update: %w", err)
	}

	return t, nil
}

// Delete deletes a team and clears its user associations.
func (s *Service) Delete(id uint) error {
	_, err := s.GetByID(id)
	if err != nil {
		return err
	}

	if err := s.repo.Delete(id); err != nil {
		return fmt.Errorf("team.service: delete: %w", err)
	}

	return nil
}

// AddMember adds a user to a team after checking if the user exists and is active.
func (s *Service) AddMember(teamID uint, userID uint) error {
	// 1. Ensure team exists
	_, err := s.GetByID(teamID)
	if err != nil {
		return err
	}

	// 2. Ensure user exists and is active
	u, err := s.userRepo.FindByID(userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrUserNotFound
		}
		return fmt.Errorf("team.service: find user for team: %w", err)
	}

	if !u.IsActive {
		return ErrUserInactive
	}

	// 3. Update member
	if err := s.repo.AddMember(teamID, userID); err != nil {
		return fmt.Errorf("team.service: add member: %w", err)
	}

	return nil
}

// RemoveMember removes a user from their current team.
func (s *Service) RemoveMember(userID uint) error {
	// 1. Ensure user exists
	_, err := s.userRepo.FindByID(userID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrUserNotFound
		}
		return fmt.Errorf("team.service: find user for removal: %w", err)
	}

	// 2. Remove relation
	if err := s.repo.RemoveMember(userID); err != nil {
		return fmt.Errorf("team.service: remove member: %w", err)
	}

	return nil
}

// ListNotes retrieves all internal HRD notes created by a specific HRD user.
func (s *Service) ListNotes(hrdUserID uint) ([]HRDNote, error) {
	return s.repo.FindNotesByHRD(hrdUserID)
}

// CreateNote validates and creates a new HRD internal note.
func (s *Service) CreateNote(hrdUserID uint, targetType string, targetTeamID, targetUserID *uint, content string) (*HRDNote, error) {
	if content == "" {
		return nil, errors.New("note content is required")
	}
	if targetType != "team" && targetType != "user" {
		return nil, errors.New("invalid target type, must be 'team' or 'user'")
	}
	if targetType == "team" && targetTeamID == nil {
		return nil, errors.New("target team ID is required")
	}
	if targetType == "user" && targetUserID == nil {
		return nil, errors.New("target user ID is required")
	}

	note := &HRDNote{
		HRDUserID:    hrdUserID,
		TargetType:   targetType,
		TargetTeamID: targetTeamID,
		TargetUserID: targetUserID,
		Content:      content,
	}

	if err := s.repo.CreateNote(note); err != nil {
		return nil, fmt.Errorf("team.service: create note: %w", err)
	}

	return note, nil
}

// DeleteNote deletes an HRD note by ID.
func (s *Service) DeleteNote(id uint, hrdUserID uint) error {
	return s.repo.DeleteNote(id, hrdUserID)
}

