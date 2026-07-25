# AI Template Generator — Task List

**Versi:** 1.1
**Tanggal:** 2026-07-25
**Status:** Ready for Implementation
**Dokumen Referensi:**
- PRD: `docs-prd/AI-Template-Generator-PRD.md`
- API Design: `docs-prd/AI-Template-Generator-API-Design.md`
- AI Builder Plan: `docs-prd/AI-Builder-Implementation-Plan.md`

**AI Provider:** Google Gemini 2.5 Flash via koboillm.com
**Estimasi Total:** 8 hari kerja
**Stack:** Go · Gin (Backend) | Next.js 15 · React 19 (Frontend)

---

## Prerequisites Checklist

- [ ] Setup Gemini API key untuk koboillm.com
- [ ] Buat database migration untuk ai_quotas dan ai_quota_logs
- [ ] Update backend/.env dengan konfigurasi AI
- [ ] Verifikasi Redis connection aktif

---

## Fase 1: Setup & Infrastructure (1-2 hari)

### Backend

- [ ] **T1.1** Update model User dengan AI quota fields
  - File: `backend/internal/user/model.go`
  - Fields: `AIQuotaMonthly`, `AIQuotaUsed`, `AIQuotaResetAt`
  - Default: `AIQuotaMonthly=100`, `AIQuotaResetAt=tanggal 1 bulan berikutnya`

- [ ] **T1.2** Buat migration untuk tabel ai_quotas dan ai_quota_logs
  - File: `backend/internal/ai/` (folder baru)
  - Tables: `ai_quotas`, `ai_quota_logs`, `ai_settings`

- [ ] **T1.3** Setup environment variables
  - File: `backend/.env`
  - Tambahkan: `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`, `GEMINI_BASE_URL`, `AI_DEFAULT_QUOTA`, `AI_RATE_LIMIT_PER_MINUTE`

- [ ] **T1.4** Buat struktur folder AI module
  ```
  backend/internal/ai/
    handler.go
    service.go
    repository.go
    model.go
    errors.go
    gemini.go
    middleware.go
    ratelimit.go
    config.go
  ```

- [ ] **T1.5** Setup Gemini API client wrapper
  - File: `backend/internal/ai/gemini.go`
  - Konfigurasi: model `gemini-2.5-flash`, base URL `https://api.koboillm.com/v1`
  - Temperature 0.7, maxOutputTokens 1024
  - Handle response parsing JSON

### Frontend

- [ ] **T1.6** Tambahkan environment variable untuk frontend
  - File: `frontend/.env`
  - Tidak perlu API key (server-side only)

---

## Fase 2: Core AI Generation (2-3 hari)

### Backend

- [ ] **T2.1** Implementasi AI Service — Generate Template
  - File: `backend/internal/ai/service.go`
  - Method: `GenerateTemplate(purpose, category, tone, length, variables)`
  - Integrasi dengan Gemini API via koboillm.com
  - Parse response JSON dari Gemini

- [ ] **T2.2** Implementasi AI Handler — Generate Endpoint
  - File: `backend/internal/ai/handler.go`
  - Endpoint: `POST /api/v1/ai/template/generate`
  - Request validation (purpose required, max 500 chars)
  - Response: content, detected_variables, quota_remaining

- [ ] **T2.3** Implementasi Variable Detection Logic
  - File: `backend/internal/ai/service.go`
  - Regex pattern: `\{\{([A-Z][A-Z0-9_]*)\}\}`
  - Generate description dan example untuk setiap variabel

- [ ] **T2.4** Register AI routes di Router
  - File: `backend/router/router.go`
  - Add AI handler to handlers struct
  - Register route: `/ai/template/generate`

### Frontend

- [ ] **T2.5** Buat RTK Query API untuk AI endpoints
  - File: `frontend/src/store/api/aiApi.ts`
  - Endpoints: `useGenerateTemplateMutation`, `useGetQuotaQuery`
  - Response types sesuai API design

- [ ] **T2.6** Buat AI Generator Page component
  - File: `frontend/src/app/ai-template/page.tsx`
  - Form inputs: purpose (textarea), category (select), tone (radio), length (radio), variables (checkbox group)
  - Loading state dengan spinner
  - Error handling dengan retry button

- [ ] **T2.7** Buat Preview Panel component
  - File: `frontend/src/components/ai/PreviewPanel.tsx`
  - Tampilkan hasil AI dengan styling variabel berbeda
  - Textarea untuk edit manual
  - Tampilkan detected variables list

- [ ] **T2.8** Add navigation route
  - File: `frontend/src/app/layout.tsx` atau routing config
  - Route: `/ai-template`
  - Role access: admin, cs, marketing

---

## Fase 3: Preview & Save Flow (2 hari)

### Backend

- [ ] **T3.1** Pastikan endpoint save template sudah berfungsi
  - File: `backend/internal/template/handler.go`
  - Endpoint: `POST /api/templates` (sudah ada, verify)

### Frontend

- [ ] **T3.2** Implementasi Save Template Flow
  - File: `frontend/src/app/ai-template/page.tsx`
  - Setelah preview, tampilkan form: nama template, category dropdown
  - POST ke `/api/templates` dengan hasil edit
  - Redirect ke `/templates` dengan success toast

- [ ] **T3.3** Implementasi Regenerate Feature
  - File: `frontend/src/components/ai/PreviewPanel.tsx`
  - Tombol "Regenerate" di preview panel
  - Counter regenerate per session (max 3x gratis)
  - Tidak mengurangi kuota saat regenerate

- [ ] **T3.4** Implementasi Variable Warning
  - Tampilkan warning saat user menghapus variabel yang terdeteksi
  - Warning style: yellow/border dengan icon

- [ ] **T3.5** Implementasi Confirmation Dialog
  - Dialog konfirmasi saat user klik "Batal"
  - Message: "Batalkan template ini? Perubahan tidak akan disimpan."

---

## Fase 4: Quota System (1-2 hari)

### Backend

- [ ] **T4.1** Implementasi AI Repository
  - File: `backend/internal/ai/repository.go`
  - Methods: `GetUserQuota`, `UpdateUserQuota`, `IncrementUsage`, `ResetQuota`

- [ ] **T4.2** Implementasi Quota Check Middleware/Service
  - File: `backend/internal/ai/middleware.go` atau dalam service
  - Check monthly quota sebelum generate
  - Check per-minute rate limit dengan Redis

- [ ] **T4.3** Implementasi Rate Limiting dengan Redis
  - File: `backend/internal/ai/ratelimit.go`
  - Redis keys: `ai:ratelimit:user:{id}:minute:{timestamp}`
  - TTL: 60 detik
  - Return 429 dengan header `Retry-After`

- [ ] **T4.4** Implementasi Auto-Reset Quota
  - Logic di service: check apakah `now >= AIQuotaResetAt`
  - Reset `AIQuotaUsed = 0`, update `AIQuotaResetAt` ke tanggal 1 bulan berikutnya

- [ ] **T4.5** Implementasi GET /api/v1/ai/quota endpoint
  - File: `backend/internal/ai/handler.go`
  - Return: monthly_limit, monthly_used, monthly_remaining, reset_at, rate_limit status

- [ ] **T4.6** Implementasi POST /api/v1/ai/quotas/reset endpoint (Admin only)
  - File: `backend/internal/ai/handler.go`
  - Reset user's quota to 0
  - Admin only middleware check

### Frontend

- [ ] **T4.7** Tampilkan Quota Progress Bar
  - File: `frontend/src/app/ai-template/page.tsx`
  - Tampilkan: `used / limit` dengan progress bar
  - Style: gradient accent color

- [ ] **T4.8** Disable Generate button saat kuota habis
  - Conditionally disable tombol
  - Tampilkan message: "Kuota habis. Hubungi Admin."

- [ ] **T4.9** Handle rate limit error response
  - Tampilkan message dengan countdown: "Terlalu banyak request. Tunggu {detik} detik."

---

## Fase 5: Admin Quota Management (1 hari)

### Backend

- [ ] **T5.1** Implementasi GET /api/v1/admin/ai/quotas endpoint
  - File: `backend/internal/ai/handler.go`
  - List all users dengan quota status
  - Pagination support

- [ ] **T5.2** Implementasi PUT /api/v1/admin/ai/quotas/:userId endpoint
  - File: `backend/internal/ai/handler.go`
  - Update monthly_limit dan is_enabled

- [ ] **T5.3** Implementasi GET /api/v1/admin/ai/quotas/:userId/history endpoint
  - File: `backend/internal/ai/handler.go`
  - Return usage history dengan filter date range

### Frontend

- [ ] **T5.4** Buat Admin AI Quota Management Page
  - File: `frontend/src/app/admin/ai/quotas/page.tsx`
  - Tabel: user_name, email, monthly_limit, used, remaining, is_enabled
  - Pagination
  - Search by user name/email

- [ ] **T5.5** Buat Quota Edit Modal
  - Inline edit untuk monthly_limit
  - Toggle switch untuk is_enabled
  - Save button

- [ ] **T5.6** Buat Usage History View
  - File: `frontend/src/app/admin/ai/quotas/[userId]/page.tsx`
  - Tabel: date, action, template_type, tokens_used
  - Date range filter

---

## Fase 6: Testing & Polish (1 hari)

### Backend

- [ ] **T6.1** Unit tests untuk AI Service
  - Test: generate template happy path
  - Test: variable detection
  - Test: quota check logic

- [ ] **T6.2** Unit tests untuk Rate Limiting
  - Test: quota exceeded error
  - Test: rate limit exceeded error
  - Test: auto-reset logic

- [ ] **T6.3** Integration test untuk API endpoints
  - Test: generate template → save template
  - Test: quota decrement after generation
  - Test: admin quota reset

### Frontend

- [ ] **T6.4** Test UI flow: full generation cycle
  - Input parameters → Generate → Preview → Edit → Save

- [ ] **T6.5** Test error handling
  - Quota exceeded display
  - Rate limit with countdown
  - Network error with retry

- [ ] **T6.6** Test permission/role-based access
  - Admin → full access
  - CS/Marketing → generate only
  - User tanpa role → redirect

- [ ] **T6.7** Responsive design check
  - Test di mobile breakpoint (768px)
  - Test tablet breakpoint (1024px)

### DevOps

- [ ] **T6.8** Update docker-compose jika perlu
  - Pastikan Redis available untuk rate limiting

---

## Task Dependencies

```
T1.1 ─┬─ T1.2 ─ T1.3 ─ T1.4 ─ T1.5 ─┬─ T2.1 ─ T2.2 ─ T2.3 ─ T2.4 ─┬─ T3.2
      │                                │                              │
T1.6 ─┘                                │                              │
                                         │                              │
                                         └─ T2.5 ─ T2.6 ─ T2.7 ─ T2.8 ─┘
                                                                              │
                                                                              ▼
                                                                        T3.1 ─ T3.3 ─ T3.4 ─ T3.5

T4.1 ─ T4.2 ─ T4.3 ─ T4.4 ─ T4.5 ─ T4.6 ─┬─ T4.7 ─ T4.8 ─ T4.9
                                           │
T5.1 ─ T5.2 ─ T5.3 ─┬─ T5.4 ─ T5.5 ─ T5.6
                     │
                     ▼
                   T6.1 ─ T6.2 ─ T6.3 ─┬─ T6.4 ─ T6.5 ─ T6.6 ─ T6.7 ─ T6.8
                                         │
                                         ▼
                                    COMPLETE
```

---

## Milestone Checklist

### M1: Setup (Done when)
- [ ] Gemini SDK integrated with koboillm.com
- [ ] User model updated with quota fields
- [ ] Environment variables configured
- [ ] Database migrations run

### M2: Core Generation (Done when)
- [ ] `POST /api/v1/ai/template/generate` returns valid response
- [ ] Frontend form submits and displays result
- [ ] Variable detection works correctly

### M3: Preview & Save (Done when)
- [ ] User can edit generated content
- [ ] User can regenerate (up to 3x)
- [ ] Template saves to database successfully

### M4: Quota System (Done when)
- [ ] Quota decrements after each generation
- [ ] Rate limit enforced (10 req/min)
- [ ] Quota display accurate on frontend

### M5: Admin Panel (Done when)
- [ ] Admin can view all user quotas
- [ ] Admin can edit user quotas
- [ ] Admin can view usage history

### M6: Testing & Polish (Done when)
- [ ] All unit tests pass
- [ ] Integration tests pass
- [ ] No critical UI bugs

---

## Notes

- Prioritas: M1 → M2 → M3 → M4 → M5 → M6
- Gemini API key untuk koboillm.com harus di-setup sebelum testing M2+
- Redis harus running untuk rate limiting di M4+
- Coordinate dengan frontend dev saat mengimplementasi M2-M3
- Pastikan base URL: `https://api.koboillm.com/v1` (BUKAN Google official API)

---

**Last Updated:** 2026-07-25
