package tasks

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/hibiken/asynq"
	"github.com/wss-builder/backend/pkg/logger"
	"go.uber.org/zap"
)

// TypeCampaignProcess is the task type for executing a single step of a campaign blast.
const TypeCampaignProcess = "campaign:process"

// CampaignProcessPayload defines the payload for campaign processing.
type CampaignProcessPayload struct {
	CampaignID uint `json:"campaign_id"`
}

// CampaignServiceIface defines what the campaign worker handler needs from the campaign service.
type CampaignServiceIface interface {
	ProcessStep(ctx context.Context, campaignID uint) error
}

// CampaignDeps holds dependencies for the campaign task handler.
type CampaignDeps struct {
	CampaignService CampaignServiceIface
}

// HandleCampaignProcess processes a single campaign recipient and schedules the next send.
func HandleCampaignProcess(deps *CampaignDeps) asynq.HandlerFunc {
	return func(ctx context.Context, t *asynq.Task) error {
		var p CampaignProcessPayload
		if err := json.Unmarshal(t.Payload(), &p); err != nil {
			return fmt.Errorf("campaign:process: unmarshal: %w: %w", err, asynq.SkipRetry)
		}

		logger.Debug("worker: processing campaign step", zap.Uint("campaign_id", p.CampaignID))

		if deps.CampaignService == nil {
			return fmt.Errorf("campaign service dependency not initialised")
		}

		if err := deps.CampaignService.ProcessStep(ctx, p.CampaignID); err != nil {
			logger.Error("worker: campaign process step failed",
				zap.Uint("campaign_id", p.CampaignID),
				zap.Error(err),
			)
			return fmt.Errorf("campaign:process: step error: %w", err)
		}

		return nil
	}
}
