# AI Template Generator — Product Requirements Document

**Versi:** 1.1
**Tanggal:** 2026-07-25
**Status:** Ready for Implementation
**Proyek:** WSS Builder — WhatsApp Service Platform
**Stack:** Go · Gin · GORM · MySQL · Redis (Backend) | Next.js 15 · React 19 · Redux Toolkit · TailwindCSS (Frontend)
**AI Provider:** Google Gemini 2.5 Flash via koboillm.com (`https://api.koboillm.com/v1`)  

---

## 1. Ringkasan Pemahaman

Fitur AI Template Generator memungkinkan pengguna (Admin, CS, Marketing) untuk membuat template pesan WhatsApp secara otomatis menggunakan AI Google Gemini 2.0 Flash, alih-alih mengetik manual. Pengguna memilih jenis template, tone, dan variabel yang diinginkan, lalu AI menghasilkan konten yang bisa diedit sebelum disimpan. Sistem ini dilengkapi keamanan berupa kuota bulanan per user dan rate limiting per menit untuk mencegah penyalahgunaan.

---

## 2. Tujuan (Goals)

| ID | Tujuan | Indikator Keberhasilan |
|----|--------|------------------------|
| G1 | Mempercepat pembuatan template pesan | Waktu pembuatan template berkurang dari rata-rata 5 menit (manual) menjadi 30 detik (AI-assisted) |
| G2 | Menstandardisasi kualitas pesan | Konsistensi tone dan format di seluruh template organisasi |
| G3 | Mengurangi beban cognitif pengguna | Pengguna tidak perlu memikirkan kata-kata dari nol |
| G4 | Mencegah overuse AI service | Kuota dan rate limit menjaga biaya tetap可控 |
| G5 | Integrasi mulus dengan sistem template existing | Template hasil AI tersimpan di tabel yang sama dengan template manual |

---

## 3. User Stories & Acceptance Criteria

### US-01: Pengguna mengakses halaman AI Template Generator

**Sebagai** pengguna (Admin, CS, Marketing),  
**saya ingin** mengakses halaman generation AI template,  
**agar** saya bisa membuat template baru dengan bantuan AI.

**Kriteria Penerimaan:**

- [ ] KP-01.1 — Halaman memuat komponen input: dropdown jenis template, radio button tone, checkbox variabel, textarea prompt tambahan, tombol "Generate"
- [ ] KP-01.2 — Informasi kuota pengguna (sisa kuota bulan ini) tampil jelas di halaman
- [ ] KP-01.3 — Jika kuota habis, tombol "Generate" nonaktif dan muncul pesan "Kuota habis. Hubungi Admin untuk penambahan kuota."
- [ ] KP-01.4 — Pengguna tanpa permission `template.create` tidak melihat halaman ini (redirect ke /templates)

---

### US-02: Pengguna mengisi parameter generation

**Sebagai** pengguna,  
**saya ingin** memilih jenis template, tone, dan variabel yang saya butuhkan,  
**agar** AI menghasilkan template yang sesuai dengan kebutuhan saya.

**Kriteria Penerimaan:**

- [ ] KP-02.1 — Dropdown "Jenis Template" menampilkan 5 opsi: Promosi, CS, Billing, Greeting, Transaction
- [ ] KP-02.2 — Radio button "Tone" menampilkan 3 opsi: Formal, Casual, Friendly
- [ ] KP-02.3 — Checkbox "Variabel" menampilkan semua variabel dari fixed base set, dengan grup: Customer, Transaction, Promo, Product, General
- [ ] KP-02.4 — Pengguna boleh memilih variabel lebih dari satu
- [ ] KP-02.5 — Textarea "Prompt Tambahan" bersifat opsional, placeholder: "Contoh: tambahkan urgency, sebutkan promo 20%"
- [ ] KP-02.6 — Semua field input memiliki label yang jelas dan placeholder yang membantu

**Daftar Variabel Tetap (Fixed Base Set):**

| Grup | Variabel | Placeholder di Preview |
|------|----------|------------------------|
| Customer | `{{name}}` | Nama Pelanggan |
| Customer | `{{phone}}` | 081234567890 |
| Customer | `{{email}}` | email@contoh.com |
| Transaction | `{{order_id}}` | ORD-20260720-001 |
| Transaction | `{{total_price}}` | Rp 150.000 |
| Transaction | `{{items}}` | 2 produk |
| Promo | `{{discount}}` | 20% |
| Promo | `{{discount_code}}` | PROMO20 |
| Promo | `{{expired_date}}` | 31 Juli 2026 |
| Product | `{{product_name}}` | Nama Produk |
| Product | `{{product_price}}` | Rp 75.000 |
| General | `{{date}}` | 20 Juli 2026 |
| General | `{{time}}` | 14:30 WIB |
| General | `{{company_name}}` | Nama Perusahaan |

---

### US-03: Pengguna memicu generation AI

**Sebagai** pengguna,  
**saya ingin** menekan tombol "Generate" dan melihat hasil dari AI,  
**agar** saya mendapatkan draft template yang bisa saya review.

**Kriteria Penerimaan:**

- [ ] KP-03.1 — Saat tombol ditekan, tampil loading spinner dan teks "Generating template..."
- [ ] KP-03.2 — Request dikirim ke backend dengan payload: jenis_template, tone, variabel_terpilih[], prompt_tambahan
- [ ] KP-03.3 — Setelah hasil diterima (maksimal 15 detik), tampil area preview dengan konten hasil AI
- [ ] KP-03.4 — Jika generation gagal, tampil pesan error: "Gagal menghasilkan template. Coba lagi." dengan tombol "Retry"
- [ ] KP-03.5 — Kuota pengguna berkurang 1 setelah generation berhasil
- [ ] KP-03.6 — Jika rate limit tercapai, tampil pesan: "Terlalu banyak request. Tunggu {detik} detik."

---

### US-04: Pengguna mereview dan mengedit hasil AI

**Sebagai** pengguna,  
**saya ingin** melihat hasil AI dan mengeditnya sebelum disimpan,  
**agar** saya bisa menyesuaikan detail kecil atau memperbaiki kesalahan AI.

**Kriteria Penerimaan:**

- [ ] KP-04.1 — Area preview menampilkan konten template hasil AI dalam format rich text (bukan kode HTML mentah)
- [ ] KP-04.2 — Pengguna bisa mengedit konten langsung di area preview
- [ ] KP-04.3 — Variabel (contoh: `{{name}}`) tampil dengan styling berbeda (warna, bold) agar mudah dikenali
- [ ] KP-04.4 — Jika pengguna menghapus variabel yang masih diperlukan, tampil warning: "Variabel yang dihapus mungkin diperlukan untuk jenis template ini."
- [ ] KP-04.5 — Tombol "Regenerate" tersedia untuk generate ulang tanpa mengurangi kuota (dalam sesi yang sama, maks 3x regenerate gratis per generation)

---

### US-05: Pengguna menyimpan template hasil AI

**Sebagai** pengguna,  
**saya ingin** menyimpan template hasil AI ke sistem,  
**agar** template tersebut tersedia untuk digunakan di campaign atau chat.

**Kriteria Penerimaan:**

- [ ] KP-05.1 — Setelah preview, pengguna diminta mengisi nama template (field "Nama Template")
- [ ] KP-05.2 — Pengguna bisa mengubah category template jika perlu (dropdown category)
- [ ] KP-05.3 — Tombol "Simpan Template" menyimpan ke endpoint POST /api/templates
- [ ] KP-05.4 — Setelah simpan berhasil, pengguna diarahkan ke halaman daftar template (/templates) dengan toast success: "Template berhasil disimpan"
- [ ] KP-05.5 — Jika pengguna menekan "Batal", konfirmasi terlebih dahulu: "Batalkan template ini? Perubahan tidak akan disimpan."

---

### US-06: Admin mengelola kuota AI pengguna

**Sebagai** Admin,  
**saya ingin** melihat dan mengatur kuota AI per pengguna,  
**agar** saya bisa mengendalikan penggunaan dan biaya AI service.

**Kriteria Penerimaan:**

- [ ] KP-06.1 — Menu "AI Quota" tersedia di sidebar Admin (submenu dari Settings atau menu terpisah)
- [ ] KP-06.2 — Tabel menampilkan: Nama User, Email, Kuota Bulanan, Kuota Terpakai, Sisa Kuota, Status (Aktif/Nonaktif)
- [ ] KP-06.3 — Admin bisa mengubah kuota bulanan per user (input number, default: 100)
- [ ] KP-06.4 — Admin bisa enable/disable AI generation per user (toggle switch)
- [ ] KP-06.5 — Kuota reset otomatis setiap awal bulan (tanggal 1, jam 00:00 WIB)
- [ ] KP-06.6 — Admin bisa melihat history penggunaan kuota per user (tanggal, jumlah request)

---

### US-07: Sistem menampilkan variabel hasil AI suggestion

**Sebagai** sistem,  
**saya ingin** menampilkan variabel yang digunakan AI di hasil generation,  
**agar** pengguna tahu variabel apa saja yang ada di template.

**Kriteria Penerimaan:**

- [ ] KP-07.1 — Di area preview, tampil daftar variabel yang terdeteksi: "Variabel terdeteksi: `{{name}}`, `{{order_id}}`, `{{total_price}}`"
- [ ] KP-07.2 — Jika variabel terdeteksi tidak ada di fixed base set, tampil warning: "AI menambahkan variabel baru: `{{custom_var}}`. Pastikan variabel ini didukung sistem."
- [ ] KP-07.3 — Pengguna bisa menghapus variabel yang tidak diperlukan dari hasil

---

## 4. Spesifikasi Fitur

### 4.1 User Flow

```
┌─────────────────┐
│  Buka Halaman   │
│  /ai-template   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐     ┌─────────────────┐
│  Cek Kuota &    │────▶│  Kuota Habis?   │───▶ Tampilkan pesan, nonaktifkan tombol
│  Permission     │     └─────────────────┘
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Isi Parameter │
│  - Jenis       │
│  - Tone        │
│  - Variabel    │
│  - Prompt      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Tekan         │
│  "Generate"    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Loading State │
│  (max 15s)     │
└────────┬────────┘
         │
    ┌────┴────┐
    │ Success │
    └────┬────┘
         │
         ▼
┌─────────────────┐
│  Preview &     │
│  Edit          │
│  (Mandatory)   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Isi Nama &    │
│  Category      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Simpan ke     │
│  /api/templates │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Redirect ke   │
│  /templates    │
│  + Toast        │
└─────────────────┘
```

### 4.2 UI Wireframe (Text-based)

```
┌──────────────────────────────────────────────────────────────────┐
│  ← Kembali ke Templates          AI Template Generator    [?]   │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  📊 Kuota Bulan Ini                                          ││
│  │  ████████░░░░░░░░░░░░░░░  42 / 100 request terpakai        ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────┐  ┌───────────────────────────────────┐│
│  │  PARAMETER           │  │  PREVIEW                          ││
│  │                      │  │                                   ││
│  │  Jenis Template *    │  │  (kosong initially)               ││
│  │  ┌─────────────────┐ │  │                                   ││
│  │  │ Pilih jenis...  │ │  │                                   ││
│  │  └─────────────────┘ │  │                                   ││
│  │                      │  │                                   ││
│  │  Tone *              │  │                                   ││
│  │  ○ Formal            │  │                                   ││
│  │  ○ Casual            │  │                                   ││
│  │  ○ Friendly          │  │                                   ││
│  │                      │  │                                   ││
│  │  Variabel            │  │                                   ││
│  │  ☑ Customer          │  │                                   ││
│  │    ☑ name            │  │                                   ││
│  │    ☑ phone           │  │                                   ││
│  │  ☑ Transaction       │  │                                   ││
│  │    ☑ order_id        │  │                                   ││
│  │    ☐ total_price     │  │                                   ││
│  │  ☐ Promo             │  │                                   ││
│  │  ☐ Product           │  │                                   ││
│  │  ☐ General           │  │                                   ││
│  │                      │  │                                   ││
│  │  Prompt Tambahan     │  │                                   ││
│  │  ┌─────────────────┐ │  │                                   ││
│  │  │                 │ │  │                                   ││
│  │  │                 │ │  │                                   ││
│  │  └─────────────────┘ │  │                                   ││
│  │                      │  │                                   ││
│  │  [ Generate ]        │  │                                   ││
│  └─────────────────────┘  └───────────────────────────────────┘│
│                                                                  │
│  (setelah generate)                                              │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  DETECTED VARIABLES: {{name}}, {{order_id}}                  ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────┐  ┌───────────────────────────────────┐│
│  │  Nama Template *    │  │  Category                         ││
│  │  ┌─────────────────┐│  │  ┌─────────────────────────────┐   ││
│  │  │                 ││  │  │ Promosi                     │   ││
│  │  └─────────────────┘│  │  └─────────────────────────────┘   ││
│  └─────────────────────┘  └───────────────────────────────────┘│
│                                                                  │
│           [ Batal ]                    [ Simpan Template ]       │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### 4.3 API Specification Summary

#### Endpoint: POST /api/ai/generate-template

**Description:** Generate template using AI Gemini

**Authentication:** Required (Bearer token)

**Request Body:**
```json
{
  "template_type": "promotion|cs|billing|greeting|transaction",
  "tone": "formal|casual|friendly",
  "variables": ["name", "phone", "order_id"],
  "additional_prompt": "string (optional)"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "content": "Halo {{name}}, pesanan Anda #{{order_id}} sudah kami terima...",
    "detected_variables": ["name", "order_id"],
    "token_used": 150
  }
}
```

**Error Responses:**

| Status | Kode | Deskripsi |
|--------|------|-----------|
| 400 | `INVALID_PARAMETERS` | Parameter tidak valid |
| 401 | `UNAUTHORIZED` | Token tidak valid |
| 403 | `PERMISSION_DENIED` | User tidak punya permission |
| 403 | `QUOTA_EXCEEDED` | Kuota habis |
| 429 | `RATE_LIMITED` | Rate limit tercapai |
| 500 | `AI_GENERATION_FAILED` | Gagal generate dari AI |

#### Endpoint: GET /api/ai/quota

**Description:** Get current user's AI quota status

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "monthly_limit": 100,
    "used": 42,
    "remaining": 58,
    "reset_at": "2026-08-01T00:00:00+07:00"
  }
}
```

#### Endpoint: GET /api/admin/ai-quotas (Admin only)

**Description:** Get all users' AI quota (Admin)

**Query Params:** `page`, `limit`, `search`

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "quotas": [
      {
        "user_id": 1,
        "user_name": "John Doe",
        "email": "john@example.com",
        "monthly_limit": 100,
        "used": 42,
        "remaining": 58,
        "is_enabled": true
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 50
    }
  }
}
```

#### Endpoint: PUT /api/admin/ai-quotas/:user_id (Admin only)

**Description:** Update user's AI quota

**Request Body:**
```json
{
  "monthly_limit": 200,
  "is_enabled": true
}
```

#### Endpoint: GET /api/admin/ai-quotas/:user_id/history (Admin only)

**Description:** Get user's AI usage history

**Query Params:** `start_date`, `end_date`

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "history": [
      {
        "id": 1,
        "user_id": 1,
        "action": "generate_template",
        "template_type": "promotion",
        "tokens_used": 150,
        "created_at": "2026-07-20T14:30:00+07:00"
      }
    ]
  }
}
```

### 4.4 Data Models

#### Table: `ai_quota_logs`

```sql
CREATE TABLE `ai_quota_logs` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `action` VARCHAR(50) NOT NULL COMMENT 'generate_template, regenerate',
  `template_type` VARCHAR(20) NOT NULL,
  `tokens_used` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  INDEX `idx_user_created` (`user_id`, `created_at`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
```

#### Table: `ai_quotas`

```sql
CREATE TABLE `ai_quotas` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT UNSIGNED NOT NULL UNIQUE,
  `monthly_limit` INT UNSIGNED NOT NULL DEFAULT 100,
  `is_enabled` BOOLEAN NOT NULL DEFAULT TRUE,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
```

#### Table: `ai_settings`

```sql
CREATE TABLE `ai_settings` (
  `id` BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `setting_key` VARCHAR(100) NOT NULL UNIQUE,
  `setting_value` TEXT NOT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Initial settings
INSERT INTO `ai_settings` (`setting_key`, `setting_value`) VALUES
('gemini_api_key', 'YOUR_API_KEY_HERE'),
('rate_limit_per_minute', '10'),
('default_monthly_quota', '100'),
('max_regenerate_per_session', '3');
```

### 4.5 Prompt Engineering Template

Sistem menggunakan prompt template berikut yang dikirim ke Gemini:

```
你是WSS Builder的消息模板生成专家。

## 任务
生成一条WhatsApp消息模板。

## 要求
- 模板类型: {template_type}
- 语气: {tone}
- 必须使用的变量: {variables}
- 额外要求: {additional_prompt}

## 变量列表
- {{name}} - 客户姓名
- {{phone}} - 电话号码
- {{email}} - 邮箱
- {{order_id}} - 订单ID
- {{total_price}} - 总价
- {{items}} - 商品列表
- {{discount}} - 折扣
- {{discount_code}} - 折扣码
- {{expired_date}} - 过期日期
- {{product_name}} - 产品名称
- {{product_price}} - 产品价格
- {{date}} - 日期
- {{time}} - 时间
- {{company_name}} - 公司名称

## 输出格式
只返回消息内容，不要额外解释。
消息应该简洁、专业、适合WhatsApp。
变量用 {{variable}} 格式保留。
消息长度: 50-500字符。
语言: 印尼语（因为目标用户是印尼企业）。
```

---

## 5. Keputusan Teknis

| ID | Keputusan | Alasan |
|----|-----------|--------|
| TD-01 | **Google Gemini 2.5 Flash via koboillm.com** sebagai AI provider | Base URL: `https://api.koboillm.com/v1` — harga terjangkau, latensi rendah, kualitas baik untuk task ini |
| TD-02 | **Semi-guided prompt** (dropdown + radio + checkbox) | Mengarahkan AI menghasilkan hasil yang lebih konsisten dibanding fully free-text |
| TD-03 | **Fixed base set + AI suggestion** untuk variabel | Mencegah AI menghasilkan variabel yang tidak didukung sistem |
| TD-04 | **Kuota per user per bulan** | Mudah dipahami user, predictable cost |
| TD-05 | **Rate limit 10 req/min** | Mencegah burst usage yang bisa membebani API |
| TD-06 | **Mandatory preview & edit** sebelum save | AI bisa salah; user harus review |
| TD-07 | **Gratis regenerate 3x per sesi** | Memberikan fleksibilitas tanpa mengurangi kuota |
| TD-08 | **Prompt di backend (Bahasa Indonesia context)** | Prompt disusun di backend agar tidak bisa dimanipulasi user |
| TD-09 | **Token counting tidak dihitung ke kuota user** | Simpler UX; kuota berdasarkan jumlah generation, bukan token |
| TD-10 | **Integrasi dengan existing template API** | Template hasil AI disimpan di tabel yang sama, tidak perlu tabel baru |

---

## 6. Keamanan & Rate Limiting

### 6.1 Quota System

| Aspek | Spesifikasi |
|-------|-------------|
| Default kuota bulanan | 100 request per user |
| Reset kuota | Otomatis tanggal 1 setiap bulan, jam 00:00 WIB |
| Kuota per role | Default sama untuk semua role; Admin bisa override |
| Nonaktifkan quota | Admin bisa disable AI generation per user |
| Histori penggunaan | Tersimpan di `ai_quota_logs`, retain 6 bulan |

### 6.2 Rate Limiting

| Aspek | Spesifikasi |
|-------|-------------|
| Rate limit | 10 request per menit per user |
| Window | Sliding window 60 detik |
| Response saat limit | HTTP 429 + header `Retry-After` |
| Implementasi | Redis INCR dengan TTL |

### 6.3 Permission

| Permission | Role | Keterangan |
|------------|------|------------|
| `ai_template.generate` | Admin, CS, Marketing | Generate template AI |
| `ai_quota.manage` | Admin | Kelola kuota user lain |
| `ai_quota.view_own` | Admin, CS, Marketing | Lihat kuota sendiri |

### 6.4 API Key Security

- Gemini API key disimpan di `ai_settings.setting_value`, tidak di-hardcode
- API key dienkripsi saat penyimpanan (AES-256)
- API key tidak pernah dikirim ke frontend
- Rate limit backend-to-Gemini: 60 req/min (sesuai limits Gemini)

---

## 7. Non-Functional Requirements

| Kategori | Kebutuhan | Target |
|----------|-----------|--------|
| **Performance** | Response time generation | < 5 detik (P95) |
| **Performance** | Max wait time untuk generation | 15 detik (timeout) |
| **Availability** | AI service uptime | 99% (handle gracefully jika Gemini down) |
| **Scalability** | Concurrent users generation | 50 simultaneous |
| **Security** | Kuota enforcement | 100% accurate, tidak bisa di-bypass |
| **Security** | Rate limit enforcement | Tidak ada circumvent |
| **UX** | Loading feedback | Spinner + teks progress |
| **UX** | Error recovery | Retry button + clear error message |
| **UX** | Mobile responsive | Support breakpoint 768px |
| **Monitoring** | Logging semua generation | User, timestamp, template_type, tokens |
| **Monitoring** | Alerting | Jika error rate > 10% atau latency > 10s |

---

## 8. Di Luar Ruang Lingkup (Out of Scope)

Fitur berikut **tidak** termasuk dalam sprint ini dan akan dipertimbangkan untuk phase berikutnya:

| Fitur | Alasan Di luar Scope |
|-------|---------------------|
| Multiple AI provider (Claude, GPT) | Fokus satu provider dulu |
| Custom variabel yang diciptakan user | Bisa ditambahkan nanti |
| Template versioning / history | V1 cukup tanpa versioning |
| AI analysis existing template | Fokus generation, bukan analysis |
| A/B testing template | Perlu data volume lebih besar |
| Integration dengan campaign | V1 tidak kirim otomatis; save-only |
| AI untuk optimize template existing | Fitur tambahan nanti |
| Multi-language prompt | V1 fokus Bahasa Indonesia |
| Scheduled regeneration | Tidak ada auto-refresh |
| Export history quota ke PDF/Excel | Reporting nanti |
| Webhook notification saat quota hampir habis | Bisa ditambahkan notifikasi |
| AI untuk Smart Reply suggestion | Modul berbeda |

---

## 9. Risiko & Mitigasi

| ID | Risiko | Severity | Mitigasi |
|----|--------|----------|----------|
| R-01 | **Gemini API down** | High | Implementasi circuit breaker; tampilkan pesan "AI sedang tidak tersedia" dengan retry manual |
| R-02 | **User滥用 quota** (bypass) | High | Backend enforce semua quota check; tidak ada client-side-only check |
| R-03 | **AI menghasilkan konten tidak pantas** | Medium | System prompt tegas; hasil AI harus di-preview sebelum save; log semua generation |
| R-04 | **Token biaya tidak terkontrol** | Medium | Rate limit + quota; monitoring biaya mingguan |
| R-05 | **Variabel AI tidak sesuai ekspektasi** | Medium | Fixed base set + detection warning; user harus review |
| R-06 | **Rate limit terlalu ketat** | Low | Default 10 req/min; Admin bisa adjust per user |
| R-07 | **UX terlalu kompleks** | Low | V1 dengan UI sederhana; iterate berdasarkan feedback |
| R-08 | **GDPR/compliance konten AI** | Low | Tidak ada PII diproses; hanya template placeholder |

---

## 10. Dependency & Milestone

### 10.1 External Dependencies

| Dependency | Status | Notes |
|------------|--------|-------|
| Google Gemini API key | Pending | Perlu account + billing aktif |
| Redis connection | Ready | Sudah ada di project |
| MySQL connection | Ready | Sudah ada di project |
| Existing template CRUD | Ready | POST /api/templates sudah ada |

### 10.2 Internal Dependencies

| Task | Bergantung pada | Status |
|------|-----------------|--------|
| Frontend UI component | Wireframe + specs | Ready to start |
| Backend AI endpoint | Gemini API setup | Pending API key |
| Quota middleware | AI endpoint | After endpoint ready |
| Admin quota management | Quota middleware | After middleware ready |
| Integration test | Semua komponen | Last |

### 10.3 Milestone Plan

| Milestone | Estimasi | Deliverables |
|-----------|----------|--------------|
| M1: Setup | 1 hari | Gemini SDK integration, tabel migration, config |
| M2: Core Generation | 2 hari | POST /api/ai/generate-template, frontend form |
| M3: Preview & Save | 2 hari | Preview component, edit capability, save to existing table |
| M4: Quota System | 1 hari | Quota check, rate limiting, quota display |
| M5: Admin Panel | 1 hari | Quota management UI |
| M6: Testing & Polish | 1 hari | Error handling, loading states, edge cases |
| **Total** | **8 hari** | |

---

## 11. Glossary

| Istilah | Definisi |
|---------|----------|
| **AI Template Generator** | Fitur untuk membuat template pesan WhatsApp menggunakan AI |
| **Generation** | Satu siklus generate template (dari input sampai dapat hasil) |
| **Regenerate** | Generate ulang dari hasil yang sudah ada (gratis maks 3x) |
| **Quota** | Batas jumlah generation per user per bulan |
| **Rate Limit** | Batas request per menit untuk mencegah abuse |
| **Fixed Base Set** | Kumpulan variabel yang sudah ditentukan dan didukung sistem |
| **Detected Variables** | Variabel yang terdeteksi di hasil AI generation |
| **Session** | Satu sesi di halaman AI Template Generator (reset saat navigasi away) |

---

## 12. Revision History

| Versi | Tanggal | Author | Perubahan |
|-------|---------|--------|-----------|
| 1.0 | 2026-07-20 | PRD Analyst | Initial draft |

---

## Appendix A: Contoh Output AI

### Input:

- Template Type: `promotion`
- Tone: `friendly`
- Variables: `[name, discount, discount_code, expired_date]`
- Additional Prompt: `Tambahkan sense of urgency`

### Expected Output:

```
Halo {{name}}! 🎉

Jangan sampai kehabisan! Gunakan kode PROMO20 untuk potongan harga {{discount}} OFF!

⏰ Promo spesial ini hanya berlaku sampai {{expired_date}}.

Simpan kode PROMO20 dan gunakan sebelum expired, ya!

Ada pertanyaan? Chat kami kapan saja!

— Tim Kami
```

### Input:

- Template Type: `cs`
- Tone: `formal`
- Variables: `[name, order_id]`
- Additional Prompt: `Konfirmasi pesanan diterima CS`

### Expected Output:

```
Yth. {{name}},

Terima kasih telah menghubungi kami. Pesanan dengan ID {{order_id}} telah kami terima dan sedang dalam proses.

Tim kami akan segera memproses pesanan Anda. Kami akan memberikan pembaruan melalui pesan ini.

Hormat kami,
Tim CS
```

---

*End of Document*
