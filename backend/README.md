# WSS Backend — WhatsApp Service Platform API

Go REST API backend for the WhatsApp Service Platform. Built with **Gin + GORM + whatsmeow + Asynq**.

> 💡 **Panduan Menjalankan:** Untuk panduan detail langkah-demi-langkah menjalankan Redis dan backend di terminal, baca [run-guide.md](../docs/run-guide.md).

---

## Quick Start

### Prerequisites
- Go 1.25+
- Docker & Docker Compose

### 1. Configure
```bash
cd backend
cp .env.example .env
# Edit .env — set DB_PASSWORD, JWT secrets (min 32 chars each)
```

### 2. Start infrastructure (MySQL + Redis)
```bash
# From project root (d:\wss-builder)
docker compose up mysql redis -d
```

### 3. Create the database (first time only)
```sql
-- Connect to MySQL
CREATE DATABASE wa_service CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 4. Run the backend
```bash
cd backend
go run ./cmd/server
```

The server starts on **http://localhost:8080**.
GORM AutoMigrate runs automatically on startup — all tables are created.
whatsmeow tables (`whatsmeow_*`) are created automatically by the library.

### 5. (Optional) Run with Docker
```bash
# From project root
docker compose up --build
```

---

## Project Structure

```
backend/
├── cmd/server/main.go          # Entrypoint — wires all dependencies
├── internal/
│   ├── auth/                   # JWT auth module (login, logout, refresh)
│   ├── user/                   # User CRUD + password management
│   ├── device/                 # WhatsApp device management + whatsmeow integration
│   │   └── manager.go          # DeviceManager singleton (client pool)
│   ├── contact/                # Contact CRUD + CSV/Excel import/export
│   ├── customer/               # Customer profiles
│   ├── inbox/                  # Shared inbox, conversations, messages
│   ├── notification/           # System notifications for admin/CS
│   ├── worker/                 # Asynq job queue
│   │   ├── client.go           # Asynq client + server factory
│   │   ├── server.go           # Task router (ServeMux)
│   │   └── tasks/              # Task handlers (inbound, outbound, reconnect)
│   ├── campaign/doc.go         # Phase 3 placeholder
│   ├── ticket/doc.go           # Phase 2 placeholder
│   └── audit/doc.go            # Phase 3 placeholder
├── pkg/
│   ├── config/                 # Viper env config loader
│   ├── database/               # MySQL (GORM) + Redis connections
│   ├── logger/                 # Zap structured logger
│   ├── middleware/             # Auth JWT, RBAC, Recovery, RequestLogger
│   ├── response/               # Standard API response helpers
│   └── validator/              # Custom validation + error messages
└── router/router.go            # Central route registration
```

---

## API Endpoints (MVP)

Base URL: `http://localhost:8080/api/v1`

### 🔑 Auth
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/login` | Public | Login with email + password |
| POST | `/auth/logout` | ✅ | Revoke refresh token |
| POST | `/auth/refresh` | Public | Get new access token |
| POST | `/auth/forgot-password` | Public | Request password reset |
| GET | `/auth/me` | ✅ | Get own profile |

### 👤 Users (Admin only)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/users` | List users (paginated) |
| POST | `/users` | Create user |
| GET | `/users/:id` | Get user detail |
| PUT | `/users/:id` | Update user |
| DELETE | `/users/:id` | Soft-delete user |
| POST | `/users/:id/reset-password` | Reset user password |
| GET | `/users/me` | Get own profile (Admin+CS) |
| PUT | `/users/me` | Update own display name (Admin+CS) |

### 📱 Devices (Admin only, CS can view)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/devices` | List devices |
| POST | `/devices` | Register new device slot |
| GET | `/devices/:id` | Get device status |
| DELETE | `/devices/:id` | Remove device |
| POST | `/devices/:id/qr` | Start QR login process |
| GET | `/devices/:id/qr-status` | Poll QR code status |
| POST | `/devices/:id/logout` | Disconnect WhatsApp session |
| POST | `/devices/:id/restart` | Restart session |

### 📋 Contacts (Admin+CS)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/contacts` | List contacts (search, paginate) |
| POST | `/contacts` | Create contact |
| GET | `/contacts/:id` | Get contact |
| PUT | `/contacts/:id` | Update contact |
| DELETE | `/contacts/:id` | Delete (Admin only) |
| POST | `/contacts/import` | Import CSV or Excel (multipart `file`) |
| GET | `/contacts/export` | Export all as CSV |

### 👥 Customers (Admin+CS)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/customers` | List customers (CS: own only) |
| POST | `/customers` | Create customer from contact |
| GET | `/customers/:id` | Customer profile |
| PUT | `/customers/:id` | Update customer |
| GET | `/customers/:id/history` | Conversation history |

### 📥 Shared Inbox (Admin+CS)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/inbox` | List conversations (filter: status, assigned_to, device_id) |
| GET | `/inbox/:id` | Get conversation + recent messages |
| POST | `/inbox/:id/assign` | Assign to CS agent |
| POST | `/inbox/:id/resolve` | Mark resolved |
| GET | `/inbox/:id/messages` | Paginated message list |
| POST | `/inbox/:id/messages` | Send reply text or media (via Asynq worker) |

### 📸 Media Upload (Admin, CS, Marketing)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/media/upload` | Upload media attachment (image, doc, audio, video max 25MB) |
| GET | `/uploads/*` | Static file delivery for uploaded attachments |

### 📢 Campaigns & Blast (Admin, Marketing, Supervisor)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/campaigns` | List all broadcast campaigns |
| GET | `/campaigns/rotation` | Live quota and anti-ban rotation status for connected devices |
| GET | `/campaigns/:id` | Detail campaign and live recipient delivery logs |
| POST | `/campaigns` | Create draft campaign (supports media attachment & multi-device rotation) |
| POST | `/campaigns/:id/submit-approval` | Submit campaign for approval |
| POST | `/campaigns/:id/approve` | Approve campaign (Admin/Supervisor) |
| POST | `/campaigns/:id/reject` | Reject campaign (Admin/Supervisor) |
| POST | `/campaigns/:id/start` | Start/run campaign delivery |
| POST | `/campaigns/:id/pause` | Pause running campaign |
| POST | `/campaigns/:id/resume` | Resume paused campaign |
| DELETE | `/campaigns/:id` | Delete campaign |

> 📖 **Panduan Fitur Lanjutan:** Baca panduan detail arsitektur media dan rotasi multi-device di [PANDUAN_FITUR_MEDIA_DAN_ROTASI.md](../docs/PANDUAN_FITUR_MEDIA_DAN_ROTASI.md).

### 🔔 Notifications (Admin+CS)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/notifications` | List notifications (filter: unread_only) |
| PUT | `/notifications/:id/read` | Mark as read |
| PUT | `/notifications/read-all` | Mark all as read |

---

## API Response Format

All endpoints return a consistent JSON envelope:

```json
// Success (list)
{
  "success": true,
  "data": [...],
  "meta": { "page": 1, "per_page": 20, "total": 150 }
}

// Error
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": { "email": "email is required" }
  }
}
```

---

## Testing with cURL

### Login
```bash
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"yourpassword"}'
```

### Register a device
```bash
curl -X POST http://localhost:8080/api/v1/devices \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Main WhatsApp Device"}'
```

### Start QR Login
```bash
curl -X POST http://localhost:8080/api/v1/devices/1/qr \
  -H "Authorization: Bearer <access_token>"

# Then poll:
curl http://localhost:8080/api/v1/devices/1/qr-status \
  -H "Authorization: Bearer <access_token>"
```

### Import Contacts from CSV
```bash
curl -X POST http://localhost:8080/api/v1/contacts/import \
  -H "Authorization: Bearer <access_token>" \
  -F "file=@contacts.csv"
# CSV columns: name,phone,email,notes
```

### Send a Reply
```bash
curl -X POST http://localhost:8080/api/v1/inbox/1/messages \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{"type":"text","body":"Hello! How can I help you?"}'
```

---

## Background Workers (Asynq)

| Task | Queue | Description |
|------|-------|-------------|
| `message:inbound` | default | Process incoming WA messages from whatsmeow events |
| `message:outbound` | default | Send WA message via whatsmeow (via `sendMessageSafely()` hook) |
| `device:reconnect` | critical | Reconnect disconnected device with retry |
| `notification:create` | low | Create system notifications for admin users |

Monitor tasks at: `http://localhost:8080` (Asynq dashboard — Phase 2)

---

## Environment Variables

See [.env.example](./.env.example) for full list.

Key variables:
```dotenv
DB_HOST=localhost        # MySQL host
DB_NAME=wa_service       # Database name
DB_USER=root             # MySQL user
DB_PASSWORD=secret       # MySQL password
REDIS_HOST=localhost     # Redis host
JWT_ACCESS_SECRET=...    # Min 32 chars
JWT_REFRESH_SECRET=...   # Min 32 chars
APP_PORT=8080
```

---

## Phase Roadmap

| Phase | Status | Scope |
|-------|--------|-------|
| 🟢 MVP | **Current** | Auth, Users, Devices, Contacts, Customers, Inbox, Notifications |
| 🟡 Phase 2 | Upcoming | Tickets, Quick Reply, RBAC, Templates, Analytics, 2FA, Blast queue |
| 🔴 Phase 3 | Future | Campaigns, Audit Log, HRD, API Webhooks, AI Assistant |

Placeholder packages ready: `internal/campaign/`, `internal/ticket/`, `internal/audit/`
