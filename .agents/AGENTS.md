# WSS Backend — Coding Standards (AGENTS.md)

## Go Module
- Module path: `github.com/wss-builder/backend`
- Entry point: `cmd/server/main.go`
- Go version: 1.25+

## Project Layout
Follow the standard Go project layout:
- `cmd/` — application entrypoints only (no business logic)
- `internal/` — domain-specific packages (not importable externally)
- `pkg/` — shared, domain-agnostic utilities (config, database, middleware, response, logger, validator)
- `router/` — all route registrations in one place

Each domain (`auth`, `user`, `device`, `contact`, `customer`, `inbox`, `notification`) must have:
- `model.go` — GORM struct definitions
- `repository.go` — DB queries only, no business logic
- `service.go` — business logic, calls repository, enqueues Asynq tasks
- `handler.go` — Gin handler functions, calls service only

## API Response Format
**Always** use helpers from `pkg/response` — never write raw `c.JSON()` in handlers except in health check.

```go
// Success
response.Success(c, data)
response.Created(c, data)
response.SuccessList(c, data, response.Meta{Page: 1, PerPage: 20, Total: 100})

// Errors
response.ValidationError(c, validator.ExtractErrors(err))
response.NotFound(c, "User")
response.Unauthorized(c, "Invalid token")
response.Forbidden(c, "Insufficient role")
response.InternalError(c)  // never expose error details
```

## Request Binding & Validation
Use `c.ShouldBindJSON(&req)` and return `response.ValidationError()` on error:

```go
var req CreateUserRequest
if err := c.ShouldBindJSON(&req); err != nil {
    response.ValidationError(c, validator.ExtractErrors(err))
    return
}
```

## Error Handling
- Repository: return `(T, error)` — wrap DB errors with `fmt.Errorf("user: %w", err)`
- Service: propagate errors up, do NOT log in repository/service — log only in handler or middleware
- Handler: check for `errors.Is(err, gorm.ErrRecordNotFound)` → `response.NotFound()`, else → `response.InternalError()`
- Panic recovery: handled globally by `middleware.Recovery()` — do NOT add defer/recover in individual handlers

## Middleware Chain Order
```
Recovery → RequestLogger → AuthMiddleware → RequireRole → Handler
```

## GORM Conventions
- All models embed `gorm.Model` (ID uint, CreatedAt, UpdatedAt, DeletedAt — soft delete)
- Use `gorm:"index"` on all foreign keys and frequently filtered fields
- Phone numbers stored in E.164 format (`+628123456789`)
- Enum-like fields: use string with `gorm:"default:'value'"` + service-level validation

## Asynq Task Naming
Task type constants must be defined in `internal/worker/tasks/`:
```go
const TypeMessageInbound  = "message:inbound"
const TypeMessageOutbound = "message:outbound"
const TypeDeviceReconnect = "device:reconnect"
```

## Authentication
- Access token: short-lived (15m), validated on every authenticated request via `middleware.AuthMiddleware`
- Refresh token: stored in DB (`refresh_tokens` table), used only at `/auth/refresh`
- Never store plain-text passwords — always bcrypt with cost 12

## whatsmeow / Device
- Never call whatsmeow client methods directly in HTTP handlers
- All outbound message sends go through Asynq: enqueue `message:outbound` task
- All inbound message events enqueue `message:inbound` task
- DeviceManager is a singleton initialized at startup

## Phase 2/3 Placeholder Folders
The following folders are created but intentionally empty (not imported anywhere):
- `internal/campaign/` — Phase 3
- `internal/ticket/` — Phase 2
- `internal/audit/` — Phase 3

Do NOT implement these until the user explicitly requests Phase 2/3 work.

## Forbidden Patterns
- No `fmt.Println` in production code — use `logger.Info/Error/Warn/Debug`
- No raw SQL strings in handlers — put them in repository
- No business logic in handlers
- No direct DB writes from worker tasks that bypass the repository layer
- No inline error format strings — use `fmt.Errorf("context: %w", err)` for wrapping
