package campaign

// Campaign Management module — FULLY IMPLEMENTED (Phase 1 MVP).
//
// Implemented features:
//   - Campaign CRUD (Draft, Schedule, Run, Pause, Resume, Cancel)
//   - Campaign targeting via recipient list (CSV/manual)
//   - Blast Engine: queued sending via Asynq worker
//   - Retry logic for failed messages
//   - Progress tracking (sent/failed counters)
//   - Template integration for message content
//
// Planned Phase 3:
//   - Campaign Approval workflow (HRD must approve before run)
//   - Contact Groups and Segments targeting
//   - Anti-Ban rate limiting (per-device throttling)
//   - Simulation/dry-run mode
//   - Duplicate and Archive campaigns
