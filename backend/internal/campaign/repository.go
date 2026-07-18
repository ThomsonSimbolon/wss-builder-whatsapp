package campaign

import (
	"fmt"

	"gorm.io/gorm"
)

// Repository handles database transactions for the campaign package.
type Repository struct {
	db *gorm.DB
}

// NewRepository creates a new campaign repository.
func NewRepository(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// Create stores a new campaign and its recipients in a transaction.
func (r *Repository) Create(c *Campaign, recipients []CampaignRecipient) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		// 1. Create the campaign
		if err := tx.Create(c).Error; err != nil {
			return fmt.Errorf("campaign.repo: create campaign: %w", err)
		}

		// 2. Associate campaign ID and insert recipients
		if len(recipients) > 0 {
			for i := range recipients {
				recipients[i].CampaignID = c.ID
				recipients[i].Status = RecipientPending
			}

			// Batch insert recipients for efficiency (e.g. 500 at a time)
			if err := tx.CreateInBatches(recipients, 500).Error; err != nil {
				return fmt.Errorf("campaign.repo: create recipients batch: %w", err)
			}
		}

		return nil
	})
}

// GetByID finds a campaign by its ID.
func (r *Repository) GetByID(id uint) (*Campaign, error) {
	var c Campaign
	if err := r.db.First(&c, id).Error; err != nil {
		return nil, fmt.Errorf("campaign.repo: get by id: %w", err)
	}
	return &c, nil
}

// List returns all campaigns ordered by newest.
func (r *Repository) List() ([]Campaign, error) {
	var campaigns []Campaign
	if err := r.db.Order("id desc").Find(&campaigns).Error; err != nil {
		return nil, fmt.Errorf("campaign.repo: list: %w", err)
	}
	return campaigns, nil
}

// Update saves modifications to a campaign.
func (r *Repository) Update(c *Campaign) error {
	if err := r.db.Save(c).Error; err != nil {
		return fmt.Errorf("campaign.repo: update: %w", err)
	}
	return nil
}

// Delete marks a campaign (and its recipients) as deleted.
func (r *Repository) Delete(id uint) error {
	return r.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("campaign_id = ?", id).Delete(&CampaignRecipient{}).Error; err != nil {
			return fmt.Errorf("campaign.repo: delete recipients: %w", err)
		}
		if err := tx.Delete(&Campaign{}, id).Error; err != nil {
			return fmt.Errorf("campaign.repo: delete campaign: %w", err)
		}
		return nil
	})
}

// GetRecipients lists all recipients for a campaign.
func (r *Repository) GetRecipients(campaignID uint) ([]CampaignRecipient, error) {
	var recipients []CampaignRecipient
	if err := r.db.Where("campaign_id = ?", campaignID).Order("id asc").Find(&recipients).Error; err != nil {
		return nil, fmt.Errorf("campaign.repo: get recipients: %w", err)
	}
	return recipients, nil
}

// GetNextPendingRecipient gets the oldest unsent recipient for a campaign.
func (r *Repository) GetNextPendingRecipient(campaignID uint) (*CampaignRecipient, error) {
	var recipient CampaignRecipient
	err := r.db.Where("campaign_id = ? AND status = ?", campaignID, RecipientPending).
		Order("id asc").
		First(&recipient).Error
	if err != nil {
		return nil, fmt.Errorf("campaign.repo: next pending recipient: %w", err)
	}
	return &recipient, nil
}

// UpdateRecipient saves recipient delivery status updates.
func (r *Repository) UpdateRecipient(recipient *CampaignRecipient) error {
	if err := r.db.Save(recipient).Error; err != nil {
		return fmt.Errorf("campaign.repo: update recipient: %w", err)
	}
	return nil
}
