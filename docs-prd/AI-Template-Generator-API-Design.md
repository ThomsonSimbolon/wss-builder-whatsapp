# AI Template Generator - API Design

**Versi:** 1.1
**Tanggal:** 2026-07-25
**Status:** Ready for Implementation
**AI Provider:** Google Gemini 2.5 Flash via koboillm.com

---

## 1. Overview

Fitur AI Template Generator memungkinkan user membuat template pesan WhatsApp menggunakan AI (Google Gemini 2.5 Flash via koboillm.com) dengan pendekatan **semi-guided**. User memberikan instruksi dasar, AI menghasilkan template lengkap dengan variabel yang dideteksi secara otomatis.

### Base URL
```
/api/v1/ai
```

### Base Convention
- Prefix: `/api/v1/api/ai` untuk Next.js frontend compatibility
- Authentication: Bearer JWT token (Authorization header)
- Response envelope sesuai `pkg/response/response.go`

---

## 2. Model Extension

### 2.1 User Model Update

```go
// Di internal/user/model.go — tambahkan field berikut

type User struct {
    gorm.Model

    // ... existing fields ...

    // AI Quota fields
    AIQuotaMonthly  int       `gorm:"default:100" json:"ai_quota_monthly"`
    AIQuotaUsed     int       `gorm:"default:0"   json:"ai_quota_used"`
    AIQuotaResetAt  time.Time `gorm:"type:datetime" json:"ai_quota_reset_at"`
}
```

### 2.2 Default Values

| Field | Default | Keterangan |
|-------|---------|------------|
| `ai_quota_monthly` | 100 | Request per bulan |
| `ai_quota_used` | 0 | Reset saat `ai_quota_reset_at` |
| `ai_quota_reset_at` | First day of next month | Auto-reset bulanan |

---

## 3. API Endpoints

### 3.1 POST `/generate-template`

Menghasilkan template pesan menggunakan AI.

#### Headers

| Header | Required | Description |
|--------|----------|-------------|
| `Authorization` | Yes | `Bearer <access_token>` |
| `Content-Type` | Yes | `application/json` |

#### Request Body

```json
{
  "purpose": "string (required)",
  "category": "string (optional)",
  "tone": "string (optional)",
  "length": "string (optional)",
  "variables": ["string"] // optional, predefined variables
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `purpose` | string | Yes | Tujuan/template pesan (e.g., "promosi produk baru", "notifikasi pengiriman") |
| `category` | string | No | Kategori template: `marketing`, `notification`, `customer_service`, `hrd` (default: `marketing`) |
| `tone` | string | No | Nuansa pesan: `friendly`, `formal`, `casual` (default: `friendly`) |
| `length` | string | No | Panjang pesan: `short` (<50 chars), `medium` (50-200), `long` (>200) (default: `medium`) |
| `variables` | string[] | No | List predefined variable names yang ingin digunakan |

**JSON Schema:**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "required": ["purpose"],
  "properties": {
    "purpose": {
      "type": "string",
      "minLength": 5,
      "maxLength": 500,
      "description": "Tujuan atau deskripsi template pesan yang ingin dibuat"
    },
    "category": {
      "type": "string",
      "enum": ["marketing", "notification", "customer_service", "hrd"],
      "default": "marketing"
    },
    "tone": {
      "type": "string",
      "enum": ["friendly", "formal", "casual"],
      "default": "friendly"
    },
    "length": {
      "type": "string",
      "enum": ["short", "medium", "long"],
      "default": "medium"
    },
    "variables": {
      "type": "array",
      "items": {
        "type": "string",
        "pattern": "^[A-Z][A-Z0-9_]*$"
      },
      "maxItems": 10,
      "description": "Nama variabel dalam format UPPERCASE_SNAKE_CASE"
    }
  }
}
```

**Request Example:**

```json
{
  "purpose": "Promosi flash sale Weekend Deals - Diskon 30% untuk produk elektronik. Mention customer name dan expiry date.",
  "category": "marketing",
  "tone": "friendly",
  "length": "medium",
  "variables": ["CUSTOMER_NAME", "EXPIRY_DATE"]
}
```

#### Response Body (201 Created)

```json
{
  "success": true,
  "data": {
    "id": "temp_abc123xyz",
    "content": "Halo {{CUSTOMER_NAME}}! Weekend Deals nih! Nikmati DISKON 30% untuk semua produk elektronik. Promo ini berlaku sampai {{EXPIRY_DATE}}. Jangan sampai kehabisan ya!",
    "variables": [
      {"name": "CUSTOMER_NAME", "description": "Nama lengkap customer", "example": "Budi Santoso"},
      {"name": "EXPIRY_DATE", "description": "Tanggal akhir promo (format: DD MMMM YYYY)", "example": "25 Juli 2026"}
    ],
    "category": "marketing",
    "quota_remaining": 97,
    "created_at": "2026-07-20T10:30:00Z"
  }
}
```

**Response Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Unique ID untuk hasil generate (temporary, untuk tracking) |
| `content` | string | Template pesan hasil generate dengan placeholder `{{VARIABLE_NAME}}` |
| `variables` | object[] | List variabel yang terdeteksi/digunakan |
| `variables[].name` | string | Nama variabel |
| `variables[].description` | string | Deskripsi penggunaan variabel |
| `variables[].example` | string | Contoh nilai untuk variabel |
| `category` | string | Kategori template yang digunakan |
| `quota_remaining` | int | Sisa quota user setelah request ini |
| `created_at` | string | Timestamp generate (ISO 8601) |

#### Error Responses

| Status | Code | Message | Description |
|--------|------|---------|-------------|
| 400 | `BAD_REQUEST` | "Purpose is required" | Field wajib tidak ada |
| 400 | `BAD_REQUEST` | "Invalid category: xxx" | Category tidak valid |
| 401 | `UNAUTHORIZED` | "Invalid or expired token" | Token tidak valid |
| 422 | `VALIDATION_ERROR` | "Validation failed" | Request body tidak valid |
| 429 | `RATE_LIMITED` | "Too many requests" | Rate limit exceeded |
| 429 | `QUOTA_EXCEEDED` | "Monthly AI quota exceeded" | Quota bulanan habis |
| 500 | `INTERNAL_ERROR` | "An unexpected error occurred" | Error server |

**Error Response Example (Quota Exceeded):**

```json
{
  "success": false,
  "error": {
    "code": "QUOTA_EXCEEDED",
    "message": "Monthly AI quota exceeded",
    "details": {
      "quota_limit": 100,
      "quota_used": 100,
      "reset_at": "2026-08-01T00:00:00Z"
    }
  }
}
```

**Error Response Example (Validation Error):**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": {
      "purpose": "Purpose must be at least 5 characters",
      "variables[0]": "Variable name must be in UPPERCASE_SNAKE_CASE format"
    }
  }
}
```

#### Rate Limit Headers

```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 8
X-RateLimit-Reset: 1750402260
Retry-After: 6
```

---

### 3.2 GET `/quotas`

Mendapatkan status quota AI user saat ini.

#### Headers

| Header | Required | Description |
|--------|----------|-------------|
| `Authorization` | Yes | `Bearer <access_token>` |

#### Request Body

Tidak ada.

#### Response Body (200 OK)

```json
{
  "success": true,
  "data": {
    "monthly_limit": 100,
    "monthly_used": 15,
    "monthly_remaining": 85,
    "reset_at": "2026-08-01T00:00:00Z",
    "is_reset_due": false,
    "rate_limit": {
      "limit_per_minute": 10,
      "remaining_this_minute": 8,
      "resets_at": "2026-07-20T10:31:00Z"
    }
  }
}
```

**Response Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `monthly_limit` | int | Batas quota bulanan |
| `monthly_used` | int | Jumlah request yang sudah digunakan bulan ini |
| `monthly_remaining` | int | Sisa quota bulan ini |
| `reset_at` | string | Timestamp reset quota berikutnya (ISO 8601) |
| `is_reset_due` | bool | Apakah quota perlu di-reset (untuk logic auto-reset) |
| `rate_limit` | object | Status rate limit per menit |
| `rate_limit.limit_per_minute` | int | Maksimum request per menit |
| `rate_limit.remaining_this_minute` | int | Sisa request untuk menit ini |
| `rate_limit.resets_at` | string | Timestamp reset rate limit (ISO 8601) |

#### Error Responses

| Status | Code | Message |
|--------|------|---------|
| 401 | `UNAUTHORIZED` | "Invalid or expired token" |
| 500 | `INTERNAL_ERROR` | "An unexpected error occurred" |

---

### 3.3 POST `/quotas/reset`

[Admin Only] Me-reset quota user tertentu.

#### Headers

| Header | Required | Description |
|--------|----------|-------------|
| `Authorization` | Yes | `Bearer <access_token>` (Admin only) |
| `Content-Type` | Yes | `application/json` |

#### Request Body

```json
{
  "user_id": 123
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `user_id` | uint | Yes | ID user yang quota-nya akan di-reset |

**JSON Schema:**

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "required": ["user_id"],
  "properties": {
    "user_id": {
      "type": "integer",
      "minimum": 1,
      "description": "User ID yang quota-nya akan di-reset"
    }
  }
}
```

#### Response Body (200 OK)

```json
{
  "success": true,
  "message": "Quota berhasil di-reset untuk user ID 123",
  "data": {
    "user_id": 123,
    "monthly_used": 0,
    "reset_at": "2026-08-01T00:00:00Z"
  }
}
```

#### Error Responses

| Status | Code | Message | Description |
|--------|------|---------|-------------|
| 400 | `BAD_REQUEST` | "User ID is required" | Field wajib tidak ada |
| 401 | `UNAUTHORIZED` | "Invalid or expired token" | Token tidak valid |
| 403 | `FORBIDDEN` | "Admin access required" | Bukan admin |
| 404 | `NOT_FOUND` | "User not found" | User ID tidak ada |
| 422 | `VALIDATION_ERROR` | "Validation failed" | Request body tidak valid |
| 500 | `INTERNAL_ERROR` | "An unexpected error occurred" | Error server |

---

## 4. Rate Limiting Strategy

### 4.1 Two-Tier Rate Limiting

| Limit Type | Scope | Max Requests | Window |
|------------|-------|--------------|--------|
| Monthly Quota | Per User | 100 | Per bulan kalender |
| Rate Limit | Per User | 10 | Per menit |

### 4.2 Implementation

**Redis Keys:**

```
# Monthly quota counter
ai:quota:user:{user_id}:monthly    # Counter, expire saat reset
ai:quota:user:{user_id}:reset_at    # Timestamp reset berikutnya

# Rate limit (sliding window)
ai:ratelimit:user:{user_id}:minute:{minute_timestamp}  # Counter, TTL 60 detik
```

**Middleware Flow:**

```go
func (h *AIHandler) checkRateLimit(userID uint) error {
    // 1. Check monthly quota
    monthlyUsed, err := h.getMonthlyUsage(userID)
    if err != nil {
        return err
    }

    monthlyLimit := h.getMonthlyLimit(userID)
    if monthlyUsed >= monthlyLimit {
        return ErrQuotaExceeded
    }

    // 2. Check per-minute rate limit
    minuteCount, err := h.getMinuteCount(userID)
    if err != nil {
        return err
    }

    if minuteCount >= 10 {
        return ErrRateLimited
    }

    // 3. Increment counters
    h.incrMonthlyUsage(userID)
    h.incrMinuteCount(userID)

    return nil
}
```

### 4.3 Rate Limit Headers

Semua endpoint AI mengembalikan header berikut:

```
X-RateLimit-Limit: 10           # Max per window
X-RateLimit-Remaining: 7        # Sisa request
X-RateLimit-Reset: 1750402260   # Unix timestamp, kapan window reset
Retry-After: 6                   # Detik sebelum bisa request lagi (hanya saat 429)
```

### 4.4 Quota Auto-Reset

```go
func (s *AIService) checkAndResetQuota(user *User) {
    now := time.Now()
    resetAt := user.AIQuotaResetAt

    if now.After(resetAt) || now.Equal(resetAt) {
        // Reset quota
        s.repo.UpdateQuota(user.ID, 0, getNextMonthReset(now))
    }
}

func getNextMonthReset(t time.Time) time.Time {
    return time.Date(t.Year(), t.Month()+1, 1, 0, 0, 0, 0, t.Location())
}
```

---

## 5. Gemini API Integration

### 5.1 Model Configuration

```go
const (
    GeminiModel     = "gemini-2.5-flash"
    GeminiAPIURL    = "https://api.koboillm.com/v1"  // Konfigurasi via environment
    MaxOutputTokens = 1024
    Temperature     = 0.7
)
```

### 5.2 Environment Variables

```bash
# Di backend/.env
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-2.5-flash
GEMINI_BASE_URL=https://api.koboillm.com/v1
AI_DEFAULT_QUOTA=100
AI_RATE_LIMIT_PER_MINUTE=10
```

### 5.2 Prompt Structure

```
SYSTEM PROMPT:
Kamu adalah AI assistant yang membuat template pesan WhatsApp.
Buat template yang:
1. Menggunakan variabel dengan format {{VARIABLE_NAME}}
2. Variabel menggunakan UPPERCASE_SNAKE_CASE
3. Pesan ringkas, jelas, dan sesuai tone yang diminta
4. Tidak menggunakan emoji berlebihan
5. Responsive untuk mobile (max 4096 karakter)

Tugas:
1. Buat template pesan sesuai input user
2. Identifikasi dan ekstrak semua variabel yang diperlukan
3. Berikan deskripsi dan contoh untuk setiap variabel

OUTPUT FORMAT (JSON):
{
  "content": "template pesan dengan {{VARIABLE}}",
  "variables": [
    {"name": "NAMA_VARIABEL", "description": "...", "example": "..."}
  ]
}

USER INPUT:
Purpose: {purpose}
Category: {category}
Tone: {tone}
Length: {length}
Predefined Variables: {variables}
```

### 5.3 Example Gemini Request

**Request Body ke Gemini API:**

```json
{
  "contents": [
    {
      "parts": [
        {
          "text": "USER INPUT:\nPurpose: Promo flash sale Weekend Deals - Diskon 30% untuk produk elektronik. Mention customer name dan expiry date.\nCategory: marketing\nTone: friendly\nLength: medium\nPredefined Variables: [CUSTOMER_NAME, EXPIRY_DATE]"
        }
      ]
    }
  ],
  "generationConfig": {
    "temperature": 0.7,
    "maxOutputTokens": 1024,
    "responseMimeType": "application/json",
    "responseSchema": {
      "type": "object",
      "properties": {
        "content": {"type": "string"},
        "variables": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "name": {"type": "string"},
              "description": {"type": "string"},
              "example": {"type": "string"}
            }
          }
        }
      }
    }
  }
}
```

**Response dari Gemini:**

```json
{
  "candidates": [
    {
      "content": {
        "parts": [
          {
            "text": "{\n  \"content\": \"Halo {{CUSTOMER_NAME}}! Weekend Deals nih! Nikmati DISKON 30% untuk semua produk elektronik. Promo ini berlaku sampai {{EXPIRY_DATE}}. Jangan sampai kehabisan ya!\",\n  \"variables\": [\n    {\"name\": \"CUSTOMER_NAME\", \"description\": \"Nama lengkap customer\", \"example\": \"Budi Santoso\"},\n    {\"name\": \"EXPIRY_DATE\", \"description\": \"Tanggal akhir promo (format: DD MMMM YYYY)\", \"example\": \"25 Juli 2026\"}\n  ]\n}"
          }
        ]
      }
    }
  ]
}
```

### 5.4 Error Handling

```go
type GeminiError struct {
    Code    int    `json:"code"`
    Message string `json:"message"`
}

func (s *AIService) handleGeminiError(err error) error {
    // Gemini-specific error handling
    if strings.Contains(err.Error(), "quota") {
        return ErrGeminiQuotaExceeded
    }
    if strings.Contains(err.Error(), "rate") {
        return ErrGeminiRateLimited
    }
    if strings.Contains(err.Error(), "timeout") {
        return ErrGeminiTimeout
    }
    return ErrAIGenerationFailed
}
```

---

## 6. Variable Detection Logic

### 6.1 Detection Rules

1. **Format:** `{{VARIABLE_NAME}}` — double curly braces dengan nama variabel uppercase
2. **Naming Convention:** UPPERCASE_SNAKE_CASE (e.g., `CUSTOMER_NAME`, `ORDER_NUMBER`)
3. **Allowed Characters:** A-Z, 0-9, underscore
4. **Minimum Length:** 2 karakter
5. **Maximum:** 20 variabel per template

### 6.2 Auto-Detection Pattern

```go
var variablePattern = regexp.MustCompile(`\{\{([A-Z][A-Z0-9_]*)\}\}`)

func extractVariables(content string) []string {
    matches := variablePattern.FindAllStringSubmatch(content, -1)

    // Deduplicate
    seen := make(map[string]bool)
    var vars []string
    for _, match := range matches {
        name := match[1]
        if !seen[name] {
            seen[name] = true
            vars = append(vars, name)
        }
    }
    return vars
}
```

### 6.3 Variable Description Generation

Gemini model akan generate deskripsi dan contoh untuk setiap variabel yang terdeteksi. Fallback description:

```go
var defaultDescriptions = map[string]string{
    "CUSTOMER_NAME":     "Nama lengkap customer",
    "PRODUCT_NAME":      "Nama produk",
    "ORDER_NUMBER":      "Nomor pesanan",
    "PRICE":             "Harga produk dalam Rupiah",
    "DATE":              "Tanggal dalam format DD MMMM YYYY",
    "TIME":              "Waktu dalam format HH:MM",
    "PROMO_CODE":        "Kode promo atau voucher",
    "LINK":              "URL atau tautan",
    "PHONE":             "Nomor telepon",
    "ADDRESS":           "Alamat lengkap",
}

func getVariableDescription(name string) string {
    // Check predefined mapping
    for prefix, desc := range defaultDescriptions {
        if strings.HasPrefix(name, prefix) {
            return desc
        }
    }
    return "Nilai dinamis untuk " + name
}
```

---

## 7. Folder Structure

```
backend/
  internal/
    ai/
      handler.go        # HTTP handlers (generate, quota)
      service.go        # Business logic, Gemini integration
      repository.go     # User quota CRUD
      model.go          # Request/Response DTOs
      errors.go         # Custom errors
      gemini.go         # Gemini API client wrapper
      middleware.go     # Rate limiting middleware
  pkg/
    ratelimit/
      ratelimit.go      # Shared rate limit utilities
```

---

## 8. Security Considerations

### 8.1 Input Sanitization

- Purpose dibatasi 500 karakter untuk mencegah prompt injection
- Variables di-validate dengan regex `^[A-Z][A-Z0-9_]*$`
- Output dari Gemini di-escape sebelum disimpan

### 8.2 Output Validation

```go
func validateGeneratedContent(content string) error {
    // Check max length (WhatsApp limit)
    if len(content) > 4096 {
        return ErrContentTooLong
    }

    // Check for potentially dangerous patterns
    dangerousPatterns := []string{"{{.", "}}."}
    for _, pattern := range dangerousPatterns {
        if strings.Contains(content, pattern) {
            return ErrInvalidVariableFormat
        }
    }

    return nil
}
```

### 8.3 Admin Quota Management

- Endpoint `/quotas/reset` hanya bisa diakses role `admin`
- Semua reset quota di-log untuk audit trail
- Admin tidak bisa me-reset quota sendiri tanpa super-admin

---

## 9. Integration with Existing Code

### 9.1 Router Integration

```go
// Di backend/router/router.go

type Handlers struct {
    // ... existing handlers ...
    AI *ai.Handler
}

// Di registerGroup():
aiGroup := group.Group("/ai", authMW)
{
    aiGroup.POST("/generate-template", h.AI.GenerateTemplate)
    aiGroup.GET("/quotas", h.AI.GetQuota)
    aiGroup.POST("/quotas/reset", adminOnly, h.AI.ResetQuota)
}
```

### 9.2 Service Layer

```go
// Di backend/cmd/server/main.go

// Setup AI handler
aiRepo := ai.NewRepository(db)
aiService := ai.NewService(aiRepo, geminiClient)
aiHandler := ai.NewHandler(aiService)

// Add to handlers struct
h.AI = aiHandler
```

### 9.3 Dependency Injection

```go
// New service needs Redis for rate limiting
func NewService(repo *Repository, redis *redis.Client, geminiAPIKey string) *Service {
    return &Service{
        repo:      repo,
        redis:     redis,
        geminiKey: geminiAPIKey,
    }
}
```

---

## 10. Testing Checklist

- [ ] Generate template dengan purpose valid
- [ ] Generate template tanpa optional fields
- [ ] Quota decrement setelah generate
- [ ] Quota reset saat new month
- [ ] Rate limit triggered setelah 10 req/min
- [ ] Quota exceeded error saat 101 req/bulan
- [ ] Variable extraction dari output Gemini
- [ ] Invalid variable format rejected
- [ ] Admin-only endpoint blocked untuk non-admin
- [ ] Response time < 10 detik untuk generate

---

## 11. Environment Variables

```bash
# Di backend/.env
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-2.5-flash
GEMINI_BASE_URL=https://api.koboillm.com/v1
AI_DEFAULT_QUOTA=100
AI_RATE_LIMIT_PER_MINUTE=10
```

---

## Appendix A: Complete JSON Schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "definitions": {
    "GenerateTemplateRequest": {
      "type": "object",
      "required": ["purpose"],
      "properties": {
        "purpose": {
          "type": "string",
          "minLength": 5,
          "maxLength": 500
        },
        "category": {
          "type": "string",
          "enum": ["marketing", "notification", "customer_service", "hrd"]
        },
        "tone": {
          "type": "string",
          "enum": ["friendly", "formal", "casual"]
        },
        "length": {
          "type": "string",
          "enum": ["short", "medium", "long"]
        },
        "variables": {
          "type": "array",
          "items": {
            "type": "string",
            "pattern": "^[A-Z][A-Z0-9_]*$"
          },
          "maxItems": 10
        }
      }
    },
    "GenerateTemplateResponse": {
      "type": "object",
      "properties": {
        "success": {"type": "boolean"},
        "data": {
          "type": "object",
          "properties": {
            "id": {"type": "string"},
            "content": {"type": "string"},
            "variables": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "name": {"type": "string"},
                  "description": {"type": "string"},
                  "example": {"type": "string"}
                }
              }
            },
            "category": {"type": "string"},
            "quota_remaining": {"type": "integer"},
            "created_at": {"type": "string", "format": "date-time"}
          }
        }
      }
    },
    "QuotaResponse": {
      "type": "object",
      "properties": {
        "success": {"type": "boolean"},
        "data": {
          "type": "object",
          "properties": {
            "monthly_limit": {"type": "integer"},
            "monthly_used": {"type": "integer"},
            "monthly_remaining": {"type": "integer"},
            "reset_at": {"type": "string", "format": "date-time"},
            "is_reset_due": {"type": "boolean"},
            "rate_limit": {
              "type": "object",
              "properties": {
                "limit_per_minute": {"type": "integer"},
                "remaining_this_minute": {"type": "integer"},
                "resets_at": {"type": "string", "format": "date-time"}
              }
            }
          }
        }
      }
    }
  }
}
```

---

## Appendix B: Error Codes Reference

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `BAD_REQUEST` | 400 | Request tidak valid atau missing required fields |
| `UNAUTHORIZED` | 401 | Token tidak valid atau expired |
| `FORBIDDEN` | 403 | Tidak punya permission |
| `NOT_FOUND` | 404 | Resource tidak ditemukan |
| `VALIDATION_ERROR` | 422 | Input validation gagal |
| `RATE_LIMITED` | 429 | Rate limit exceeded (per-minute) |
| `QUOTA_EXCEEDED` | 429 | Monthly quota exceeded |
| `INTERNAL_ERROR` | 500 | Server error |
