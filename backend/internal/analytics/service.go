package analytics

import "gorm.io/gorm"

// Service wraps repository access with business logic.
type Service struct {
	repo *Repository
}

// NewService creates a new analytics service.
func NewService(db *gorm.DB) *Service {
	return &Service{
		repo: NewRepository(db),
	}
}

// GetDeviceStats returns device connection analytics.
func (s *Service) GetDeviceStats() (*DeviceAnalytics, error) {
	return s.repo.GetDeviceAnalytics()
}

// GetCSStats returns per-agent CS performance statistics.
func (s *Service) GetCSStats() ([]CSAgentStats, error) {
	return s.repo.GetCSAgentStats()
}

// GetResponseTimeStats returns response time analytics for the given number of days.
func (s *Service) GetResponseTimeStats(days int) (*ResponseTimeAnalytics, error) {
	if days <= 0 {
		days = 7 // default to last 7 days
	}
	return s.repo.GetResponseTimeAnalytics(days)
}

// GetCampaignStats returns campaign broadcast analytics.
func (s *Service) GetCampaignStats() (*CampaignAnalytics, error) {
	return s.repo.GetCampaignAnalytics()
}
