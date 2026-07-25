# AI Builder — Comprehensive Implementation Plan

**Versi:** 1.0  
**Tanggal:** 2026-07-25  
**Status:** Ready for Implementation  
**Proyek:** WSS Builder — WhatsApp Service Platform  

---

## 1. Executive Summary

Dokumen ini merangkum rencana implementasi **AI Builder** — satu sistem terintegrasi yang menyediakan berbagai fitur AI untuk meningkatkan efisiensi setiap role di WSS Builder.

### AI Provider Configuration

| Parameter | Value |
|-----------|-------|
| Base URL | `https://api.koboillm.com/v1` |
| Model | `gemini-2.5-flash` |
| API Key | `GEMINI_API_KEY` (environment variable) |

### Fitur AI yang Direkomendasikan

Setelah analisis workflow setiap role, berikut fitur AI yang dipilih untuk diimplementasikan:

| # | Fitur | Role Utama | Priority | Estimasi |
|---|-------|-----------|----------|----------|
| 1 | AI Template Generator | Marketing, CS, Admin | **P1** | 8 hari |
| 2 | AI Smart Reply Suggestion | CS | **P2** | 5 hari |
| 3 | AI Conversation Summarizer | CS, HRD | **P3** | 3 hari |
| 4 | AI Contact Intelligence | Marketing, Admin | **P4** | 4 hari |
| 5 | AI Performance Insights | HRD, Admin | **P5** | 5 hari |

**Total Estimasi:** ~25 hari kerja (5 minggu)

---

## 2. AI Provider Setup

### 2.1 Environment Variables

Tambahkan ke `backend/.env`:

```bash
# AI Builder Configuration
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
GEMINI_BASE_URL=https://api.koboillm.com/v1

# AI Quota Settings
AI_DEFAULT_MONTHLY_QUOTA=100
AI_RATE_LIMIT_PER_MINUTE=10
AI_RATE_LIMIT_PER_DAY=500

# Feature Flags
AI_FEATURE_TEMPLATE_GENERATOR=true
AI_FEATURE_SMART_REPLY=true
AI_FEATURE_SUMMARIZER=true
AI_FEATURE_CONTACT_INTEL=true
AI_FEATURE_PERFORMANCE_INSIGHTS=true
```

### 2.2 Shared AI Infrastructure

```
backend/internal/ai/
├── ai.go                    # Main AI service entry point
├── config.go               # Configuration loader
├── client.go               # Generic AI client (unified interface)
├── errors.go               # Shared AI errors
├── quota.go                # Quota management (shared across features)
├── ratelimit.go            # Rate limiting (shared across features)
├── repository.go           # AI quota/logs data access
└── models.go               # Shared models

backend/internal/ai/features/
├── template/               # AI Template Generator (P1)
│   ├── handler.go
│   ├── service.go
│   └── prompter.go
├── smartreply/             # AI Smart Reply (P2)
│   ├── handler.go
│   ├── service.go
│   └── prompter.go
├── summarizer/             # AI Conversation Summarizer (P3)
│   ├── handler.go
│   ├── service.go
│   └── prompter.go
├── contactintel/           # AI Contact Intelligence (P4)
│   ├── handler.go
│   ├── service.go
│   └── prompter.go
└── performance/            # AI Performance Insights (P5)
    ├── handler.go
    ├── service.go
    └── prompter.go
```

---

## 3. Feature Specifications

### Feature 1: AI Template Generator (P1)

**PRD:** Sudah ada di `docs-prd/AI-Template-Generator-PRD.md`

**Scope:**
- Generate template pesan WhatsApp via AI
- Parameter: purpose, category, tone, length, variables
- Preview + edit sebelum save
- Kuota per user per bulan
- Admin quota management

**API Endpoints:**
- `POST /api/v1/ai/template/generate` — Generate template
- `GET /api/v1/ai/quota` — Get user quota
- `GET /api/v1/admin/ai/quotas` — List all quotas (Admin)
- `PUT /api/v1/admin/ai/quotas/:userId` — Update quota (Admin)

**Frontend Pages:**
- `/ai-template` — Generator UI
- `/admin/ai-quotas` — Admin quota management

**Estimasi:** 8 hari

---

### Feature 2: AI Smart Reply Suggestion (P2)

**Tujuan:** Membantu CS menjawab chat lebih cepat dengan inline suggestion.

**User Flow:**
1. CS membuka chat di Shared Inbox
2. Saat CS mulai mengetik, AI menganalisis konteks percakapan
3. AI menampilkan 1-3 suggestion reply yang relevan
4. CS bisa klik suggestion atau tetap ketik manual
5. Suggestion tidak mengurangi kuota

**Parameter:**
- Conversation history (last 10 messages)
- Customer profile (jika ada)
- Time of day
- Quick replies existing

**API Endpoint:**
- `POST /api/v1/ai/smartreply/suggest` — Get reply suggestions

**Request:**
```json
{
  "conversation_id": 123,
  "context": "optional additional context from CS",
  "count": 3
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "suggestions": [
      {
        "id": "sug_001",
        "content": "Terima kasih sudah menghubungi kami. Bisa dijelaskan lebih detail masalah yang Anda alami?",
        "confidence": 0.92,
        "source": "ai_generated"
      },
      {
        "id": "sug_002",
        "content": "Baik, kami akan segera memproses pesanan Anda.",
        "confidence": 0.85,
        "source": "quick_reply_similar"
      }
    ],
    "quota_used": 0
  }
}
```

**Business Rules:**
- Tidak mengurangi kuota user
- Rate limit: 30 req/min per user
- Timeout: 3 detik
- Fallback: tampilkan quick replies yang ada

**Estimasi:** 5 hari

---

### Feature 3: AI Conversation Summarizer (P3)

**Tujuan:** Auto-generate summary saat conversation resolved untuk referensi future.

**Trigger:**
- Saat CS klik "Resolve" conversation
- Bisa juga dipanggil manual dari conversation detail

**API Endpoint:**
- `POST /api/v1/ai/summarize/conversation` — Generate summary

**Request:**
```json
{
  "conversation_id": 123,
  "purpose": "handoff|reference|escalation"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "summary": {
      "short_summary": "Customer menanyakan status pengiriman order ORD-123. CS memberikan tracking number.",
      "key_points": [
        "Order ID: ORD-123",
        "Metode pengiriman: JNE Regular",
        "Tracking: JNE123456789",
        "Estimasi sampai: 2-3 hari kerja"
      ],
      "sentiment": "positive",
      "topics": ["pengiriman", "order status", "tracking"],
      "action_items": [],
      "customer_mood": "neutral"
    },
    "quota_used": 1
  }
}
```

**Storage:**
- Summary disimpan di conversation record
- Tampil di customer profile history
- Tampil di HRD Team Activity

**Estimasi:** 3 hari

---

### Feature 4: AI Contact Intelligence (P4)

**Tujuan:** Analisis kontak untuk suggest segmentasi, labeling, dan enrichment.

**Sub-features:**

#### 4a. Smart Segmentation Suggestion
- Analyze contact behavior → suggest segment
- `POST /api/v1/ai/contacts/suggest-segments`

#### 4b. Duplicate Detection
- Find similar contacts based on name/phone/email
- `POST /api/v1/ai/contacts/find-duplicates`

#### 4c. Contact Enrichment
- Suggest additional fields based on conversation history
- `POST /api/v1/ai/contacts/enrich`

**API Endpoint:**
- `POST /api/v1/ai/contacts/analyze` — Full contact analysis

**Request:**
```json
{
  "contact_ids": [1, 2, 3],
  "include_history": true,
  "analysis_type": "all|segments|duplicates|enrichment"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "suggested_segments": [
      {
        "name": "Hot Leads - Tanya Produk",
        "filters": {"labels": ["lead"], "has_conversation": true},
        "contact_count": 45,
        "confidence": 0.88
      }
    ],
    "duplicates": [
      {
        "contacts": [
          {"id": 1, "name": "Budi Santoso", "phone": "628123456789"},
          {"id": 5, "name": "Budi S", "phone": "6281234567890"}
        ],
        "similarity": 0.95
      }
    ],
    "enrichment_suggestions": [
      {
        "contact_id": 1,
        "suggested_fields": {
          "company": "PT Contoh Indonesia",
          "notes": "Interested in bulk order"
        },
        "confidence": 0.72
      }
    ],
    "quota_used": 1
  }
}
```

**Estimasi:** 4 hari

---

### Feature 5: AI Performance Insights (P5)

**Tujuan:** Berikan insights untuk HRD berdasarkan Team Activity data.

**Sub-features:**

#### 5a. Weekly Digest
- Auto-generated performance summary setiap minggu
- Tampil di HRD Dashboard

#### 5b. Coaching Suggestions
- Identify area untuk improvement per CS
- Personalized tips berdasarkan pattern

#### 5c. Trend Analysis
- Response time trend
- Resolution rate trend
- CS performance comparison

**API Endpoint:**
- `GET /api/v1/ai/performance/insights` — Get performance insights
- `GET /api/v1/ai/performance/digest` — Get weekly digest

**Request:**
```json
{
  "period": "weekly|monthly",
  "team_id": 1,
  "include_comparisons": true
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "summary": {
      "total_conversations": 234,
      "avg_response_time_seconds": 45,
      "resolution_rate": 0.89,
      "customer_satisfaction": 4.2
    },
    "top_performers": [
      {
        "user_id": 5,
        "name": "Sarah CS",
        "metrics": {
          "avg_response_time": 25,
          "resolution_rate": 0.95,
          "conversations_handled": 78
        }
      }
    ],
    "areas_for_improvement": [
      {
        "user_id": 8,
        "name": "John CS",
        "issue": "Response time above average",
        "suggestion": "Consider using more quick replies for common questions",
        "potential_impact": "Could reduce response time by 30%"
      }
    ],
    "trends": {
      "response_time_change": -12,
      "resolution_rate_change": 5,
      "volume_change": 23
    },
    "quota_used": 1
  }
}
```

**Estimasi:** 5 hari

---

## 4. Shared Quota System

### 4.1 Quota Allocation

| Feature | Kuota per Request | Notes |
|---------|-------------------|-------|
| Template Generator | 1 | Per generation |
| Smart Reply | 0 | Free feature |
| Summarizer | 1 | Per summary |
| Contact Intelligence | 1 | Per analysis |
| Performance Insights | 1 | Per request |

### 4.2 Unified Quota Response

```json
{
  "success": true,
  "data": {
    "quota": {
      "monthly_limit": 100,
      "monthly_used": 42,
      "monthly_remaining": 58,
      "reset_at": "2026-08-01T00:00:00+07:00",
      "usage_by_feature": {
        "template_generator": 25,
        "summarizer": 10,
        "contact_intelligence": 5,
        "performance_insights": 2
      }
    },
    "rate_limit": {
      "limit_per_minute": 10,
      "remaining_this_minute": 7,
      "resets_at": "2026-07-25T14:32:00+07:00"
    }
  }
}
```

### 4.3 Quota Storage Tables

```sql
-- Table: ai_quotas
CREATE TABLE `ai_quotas` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT UNSIGNED NOT NULL UNIQUE,
  `monthly_limit` INT UNSIGNED NOT NULL DEFAULT 100,
  `is_enabled` BOOLEAN NOT NULL DEFAULT TRUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);

-- Table: ai_quota_logs
CREATE TABLE `ai_quota_logs` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `feature` VARCHAR(50) NOT NULL COMMENT 'template_generator, smart_reply, summarizer, contact_intel, performance',
  `action` VARCHAR(50) NOT NULL COMMENT 'generate, suggest, summarize, analyze, insight',
  `tokens_used` INT UNSIGNED DEFAULT 0,
  `metadata` JSON,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_user_created` (`user_id`, `created_at`),
  INDEX `idx_feature` (`feature`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);

-- Table: ai_settings
CREATE TABLE `ai_settings` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `setting_key` VARCHAR(100) NOT NULL UNIQUE,
  `setting_value` TEXT NOT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Initial settings
INSERT INTO `ai_settings` (`setting_key`, `setting_value`) VALUES
('gemini_api_key', 'YOUR_API_KEY_HERE'),
('gemini_model', 'gemini-2.5-flash'),
('gemini_base_url', 'https://api.koboillm.com/v1'),
('rate_limit_per_minute', '10'),
('default_monthly_quota', '100'),
('feature_template_generator', 'true'),
('feature_smart_reply', 'true'),
('feature_summarizer', 'true'),
('feature_contact_intel', 'true'),
('feature_performance', 'true');
```

---

## 5. Implementation Roadmap

### Phase 1: Foundation (Week 1-2)

```
┌─────────────────────────────────────────────────────────────────┐
│  AI TEMPLATE GENERATOR                                          │
│                                                                 │
│  Day 1-2: Setup                                                │
│  ├─ AI Client infrastructure (client.go, config.go)            │
│  ├─ Quota tables migration                                      │
│  └─ Environment variables                                       │
│                                                                 │
│  Day 3-4: Backend Core                                          │
│  ├─ Gemini API integration                                      │
│  ├─ Generate template endpoint                                  │
│  └─ Quota middleware                                            │
│                                                                 │
│  Day 5-6: Frontend                                              │
│  ├─ AI Template Generator page                                  │
│  ├─ Preview panel with variable highlighting                     │
│  └─ Save to existing template API                               │
│                                                                 │
│  Day 7-8: Admin Panel                                           │
│  ├─ Quota management page                                      │
│  └─ Usage history view                                         │
└─────────────────────────────────────────────────────────────────┘
```

**Deliverables:**
- [x] AI Template Generator fully functional
- [x] Unified quota system ready
- [x] Admin quota management ready

---

### Phase 2: Smart Communication (Week 2-3)

```
┌─────────────────────────────────────────────────────────────────┐
│  AI SMART REPLY + SUMMARIZER                                   │
│                                                                 │
│  Day 9-10: Smart Reply Backend                                  │
│  ├─ Suggest endpoint with context analysis                      │
│  ├─ Conversation context extraction                             │
│  └─ Quick reply similarity matching                             │
│                                                                 │
│  Day 11-12: Smart Reply Frontend                                │
│  ├─ Inline suggestion UI in Inbox chat                          │
│  ├─ Click-to-use suggestion                                    │
│  └─ Rate limit handling                                         │
│                                                                 │
│  Day 13-14: Conversation Summarizer                            │
│  ├─ Summary generation endpoint                                 │
│  ├─ Storage in conversation record                             │
│  └─ Integration with resolve flow                              │
│                                                                 │
│  Day 15: Integration & Polish                                   │
│  ├─ Connect summarizer to resolve button                       │
│  └─ Test full flow                                             │
└─────────────────────────────────────────────────────────────────┘
```

**Deliverables:**
- [x] AI Smart Reply suggestions in Inbox
- [x] Auto-summary on conversation resolve
- [x] Summary visible in customer profile

---

### Phase 3: Intelligence (Week 3-4)

```
┌─────────────────────────────────────────────────────────────────┐
│  AI CONTACT INTELLIGENCE                                        │
│                                                                 │
│  Day 16-17: Backend                                             │
│  ├─ Contact analysis endpoint                                   │
│  ├─ Segmentation suggestion logic                               │
│  ├─ Duplicate detection algorithm                               │
│  └─ Enrichment suggestion engine                                │
│                                                                 │
│  Day 18-19: Frontend Integration                                 │
│  ├─ Analysis trigger in Contacts page                           │
│  ├─ Suggestion display cards                                    │
│  └─ One-click apply suggestions                                 │
│                                                                 │
│  Day 20: Integration                                            │
│  └─ Connect to existing segment/label system                    │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│  AI PERFORMANCE INSIGHTS                                        │
│                                                                 │
│  Day 21-22: Backend                                             │
│  ├─ Insights aggregation service                                │
│  ├─ Trend calculation                                           │
│  ├─ Coaching suggestion engine                                   │
│  └─ Weekly digest generation                                    │
│                                                                 │
│  Day 23-24: Frontend                                            │
│  ├─ Insights widget in HRD Dashboard                            │
│  ├─ Top/bottom performers list                                  │
│  ├─ Trend charts                                                │
│  └─ Coaching suggestions display                                 │
│                                                                 │
│  Day 25: Testing & Polish                                        │
│  └─ Full integration test                                        │
└─────────────────────────────────────────────────────────────────┘
```

**Deliverables:**
- [x] AI-powered contact analysis
- [x] Suggested segments and labels
- [x] Performance insights in HRD Dashboard
- [x] Weekly digest automation

---

## 6. Task Dependencies

```
Phase 1: Foundation
├── T1.1: AI Infrastructure Setup (Blocker for all)
├── T1.2: Quota System
├── T1.3: Template Generator Backend
├── T1.4: Template Generator Frontend
└── T1.5: Admin Quota Management

Phase 2: Smart Communication
├── T2.1: Smart Reply Backend (depends on T1.1)
├── T2.2: Smart Reply Frontend (depends on T2.1)
├── T2.3: Summarizer Backend (depends on T1.1)
└── T2.4: Summarizer Integration (depends on T2.3)

Phase 3: Intelligence
├── T3.1: Contact Intelligence Backend (depends on T1.1)
├── T3.2: Contact Intelligence Frontend (depends on T3.1)
├── T3.3: Performance Insights Backend (depends on T1.1)
└── T3.4: Performance Insights Frontend (depends on T3.3)
```

---

## 7. API Routes Summary

### Public AI Endpoints (Authenticated Users)

| Method | Endpoint | Description | Quota |
|--------|----------|-------------|-------|
| POST | `/api/v1/ai/template/generate` | Generate template | Yes |
| POST | `/api/v1/ai/smartreply/suggest` | Get reply suggestions | No |
| POST | `/api/v1/ai/summarize/conversation` | Summarize conversation | Yes |
| POST | `/api/v1/ai/contacts/analyze` | Analyze contacts | Yes |
| GET | `/api/v1/ai/performance/insights` | Get performance insights | Yes |
| GET | `/api/v1/ai/performance/digest` | Get weekly digest | Yes |
| GET | `/api/v1/ai/quota` | Get user quota status | No |

### Admin Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/admin/ai/quotas` | List all quotas |
| GET | `/api/v1/admin/ai/quotas/:userId` | Get user quota detail |
| PUT | `/api/v1/admin/ai/quotas/:userId` | Update user quota |
| GET | `/api/v1/admin/ai/quotas/:userId/history` | Get usage history |
| POST | `/api/v1/admin/ai/quotas/:userId/reset` | Reset user quota |
| GET | `/api/v1/admin/ai/settings` | Get AI settings |
| PUT | `/api/v1/admin/ai/settings` | Update AI settings |

---

## 8. Frontend Structure

```
frontend/src/app/
├── ai-template/
│   └── page.tsx              # AI Template Generator
├── admin/
│   └── ai/
│       ├── quotas/
│       │   ├── page.tsx      # Quota management list
│       │   └── [userId]/
│       │       └── page.tsx  # User quota detail
│       └── settings/
│           └── page.tsx      # AI settings
└── api/                      # API route handlers if needed

frontend/src/components/
├── ai/
│   ├── QuotaDisplay.tsx      # Shared quota indicator
│   ├── AIGeneratorForm.tsx   # Template generator form
│   ├── PreviewPanel.tsx       # AI output preview
│   ├── SmartReplyPopup.tsx   # Inline suggestion popup
│   ├── InsightCard.tsx       # Performance insight card
│   └── ContactAnalysisPanel.tsx
└── inbox/
    └── ChatComposer.tsx      # Updated with AI suggestions

frontend/src/store/api/
├── aiApi.ts                  # AI endpoints RTK Query
├── templateApi.ts           # Extended with AI generation
├── inboxApi.ts              # Extended with summarization
└── contactApi.ts            # Extended with analysis
```

---

## 9. Cost Estimation

### Gemini API Costs (Reference)

| Model | Input | Output |
|-------|-------|--------|
| gemini-2.5-flash | ~$0.075/1M tokens | ~$0.30/1M tokens |

### Estimated Monthly Usage

| Feature | Est. Requests/User/Month | Est. Users | Total Requests | Est. Cost |
|---------|-------------------------|------------|----------------|-----------|
| Template Generator | 20 | 50 | 1,000 | ~$0.50 |
| Smart Reply | 0 (free) | 20 CS | - | $0 |
| Summarizer | 10 | 20 CS | 200 | ~$0.10 |
| Contact Intel | 5 | 10 | 50 | ~$0.05 |
| Performance | 8 | 5 | 40 | ~$0.02 |

**Estimated Monthly Cost:** ~$0.67/month (very affordable)

---

## 10. Risk Mitigation

| Risk | Severity | Mitigation |
|------|----------|------------|
| AI API down | High | Circuit breaker; graceful degradation with cached quick replies |
| Quota bypass | High | Server-side enforcement only; no client trust |
| Slow response | Medium | Timeout 10s; show skeleton loading; allow skip |
| Cost overrun | Medium | Monthly quota per user; Admin can adjust limits |
| Inappropriate content | Medium | Content filtering; Admin can disable per user |

---

## 11. Next Steps

1. **Approve Plan** — Konfirmasi urutan prioritas
2. **Setup Gemini API** — Dapatkan API key untuk koboillm.com
3. **Database Migration** — Buat tabel ai_quotas dan ai_quota_logs
4. **Start Phase 1** — Implementasi AI Template Generator

---

**Last Updated:** 2026-07-25
**Author:** AI Builder Implementation Team
