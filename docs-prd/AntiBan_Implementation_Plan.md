# Rencana Full Implementasi Proteksi Anti-Ban WhatsApp

**Versi:** 1.0  
**Tanggal:** 2026-07-19  
**Project:** WSS Builder — WhatsApp Service Platform  
**Status:** Draft — Menunggu Approval

---

## Ringkasan Eksekutif

Dokumen ini berisi rencana implementasi lengkap proteksi anti-ban untuk fitur **Blast** dan **Schedule** di platform WSS Builder. Tujuannya adalah **meminimalkan risiko ban nomor WhatsApp** saat digunakan untuk pengiriman massal, bukan menjamin 100% aman (karena tidak ada satupun strategi yang bisa menjamin hal tersebut).

**Disclaimer:** Tidak ada strategi yang 100% menjamin nomor WhatsApp tidak di-ban. WhatsApp menggunakan sistem detection yang tidak dipublikasikan dan terus berubah. Implementasi ini bertujuan membuat pattern pengiriman terlihat "manusiawi" dan "biasa", bukan bot/spammer.

---

## 1. Latar Belakang

### 1.1 Kondisi Saat Ini

Berdasarkan audit kode yang dilakukan pada 2026-07-19, fitur Blast & Schedule sudah memiliki proteksi dasar berupa random delay (5-15 detik) antar pesan. Namun, beberapa proteksi kritis belum diimplementasi:

| Risiko | Severity | Status |
|--------|----------|--------|
| `ASYNQ_CONCURRENCY=10` memungkinkan parallel send | 🔴 HIGH | Belum di-fix |
| Tidak ada daily limit per device | 🔴 HIGH | Belum ada |
| Placeholder anti-ban rate limiter (belum implemented) | 🔴 HIGH | Placeholder only |
| Tidak ada ban detection | 🟡 MEDIUM | Belum ada |
| Tidak ada warmup period | 🟡 MEDIUM | Belum ada |
| Tidak ada failed ratio check | 🟡 MEDIUM | Belum ada |
| Tidak ada session rotation | 🟡 MEDIUM | Belum ada |

### 1.2 Tujuan Implementasi

1. **Meminimalkan risiko ban** nomor WhatsApp saat blast massal
2. **Deteksi dini** sinyal ban untuk mencegah kerusakan lebih lanjut
3. **Pattern pengiriman natural** yang terlihat seperti aktivitas manusia biasa
4. **Audit trail lengkap** untuk tracking dan troubleshooting

---

## 2. Jaminan & Batasan

### 2.1 Apa yang BISA Dijamin

| Jaminan | Penjelasan |
|---------|------------|
| ✅ Pattern pengiriman lebih "manusiawi" | Delay acak + daily limit membuat pengiriman terlihat natural |
| ✅ Deteksi diri lebih cepat | Notifikasi kalau ada sinyal ban → bisa stop sebelum ban |
| ✅ Batas aman per nomor | Daily limit mencegah number exhaustion |
| ✅ Audit trail yang jelas | Tahu persis kenapa campaign berhenti |
| ✅ Konfigurasi yang fleksibel | Setiap parameter bisa disesuaikan per kebutuhan |

### 2.2 Apa yang TIDAK BISA Dijamin

| Batasan | Penjelasan |
|---------|------------|
| ❌ Ban dari WhatsApp sendiri | WhatsApp bisa ban tanpa alasan yang jelas |
| ❌ Ban karena konten | Pesan yang dilaporkan spam oleh penerima tetap beresiko |
| ❌ Ban karena terlalu banyak laporan | Meskipun pattern normal |
| ❌ Ban karena IP yang di-flag | Jika hosting/VPS sudah di-blacklist WhatsApp |
| ❌ Ban karena violation Terms of Service | Pelanggaran TOS WhatsApp tidak bisa di-detect |

### 2.3 Faktor Risiko External

| Faktor | Tingkat Risiko | Penjelasan |
|--------|---------------|------------|
| WhatsApp Detection System | Tidak bisa diprediksi | WhatsApp tidak mempublikasikan algoritma detection mereka |
| User Reports | HIGH | Jika penerima melaporkan pesan sebagai spam, risiko ban meningkat |
| Content Quality | MEDIUM | Pesan promotional berlebihan lebih sering dilaporkan |
| Sending Pattern | HIGH | Pengiriman burst (banyak dalam waktu singkat) lebih mudah di-flag |
| Device Age | MEDIUM | Nomor baru lebih rentan dibanding nomor lama |
| Account History | MEDIUM | Nomor dengan history pengirimanclean lebih aman |

---

## 3. Rencana Implementasi

### 3.1 Timeline Overview

```
Fase 1: Quick Wins        →  1-2 hari kerja
Fase 2: Core Protection   →  3-5 hari kerja
Fase 3: Advanced          →  5-7 hari kerja
Fase 4: Monitoring        →  2-3 hari kerja
─────────────────────────────────────────
Total                      →  11-17 hari kerja
```

---

### Fase 1: Quick Wins

**Tujuan:** Mitigasi risiko tertinggi dengan perubahan minimal  
**Timeline:** 1-2 hari kerja  
**Risiko Implementasi:** LOW

#### Task 1.1: Turunkan ASYNQ_CONCURRENCY

| Detail | Nilai |
|--------|-------|
| **File** | `backend/.env` |
| **Perubahan** | `ASYNQ_CONCURRENCY=10` → `ASYNQ_CONCURRENCY=3` |
| **Alasan** | Mencegah pengiriman parallel yang mengabaikan delay |
| **Dampak** | Mengurangi risiko burst sending |

```env
# Sebelum
ASYNQ_CONCURRENCY=10

# Sesudah
ASYNQ_CONCURRENCY=3
```

#### Task 1.2: Validasi Input Delay

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/campaign/handler.go` |
| **Perubahan** | Tambah validasi minimum 10 detik, maximum 60 detik |
| **Alasan** | Mencegah delay terlalu cepat (< 10 detik) atau terlalu lama (> 60 detik) |

```go
// Validasi di handler.go - Create function
if req.DelayMin < 10 {
    req.DelayMin = 10 // Minimum 10 detik
}
if req.DelayMax > 60 {
    req.DelayMax = 60 // Maximum 60 detik
}
if req.DelayMax < req.DelayMin {
    req.DelayMax = req.DelayMin + 10
}
```

#### Task 1.3: Maximum Recipients Per Batch

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/campaign/handler.go` |
| **Perubahan** | Batasi max 200 recipients per campaign creation |
| **Alasan** | Mencegah blast terlalu besar dalam satu campaign |

```go
// Validasi di handler.go - Create function
const MaxRecipientsPerCampaign = 200

if len(req.Recipients) > MaxRecipientsPerCampaign {
    response.BadRequest(c, fmt.Sprintf(
        "maksimal %d recipient per campaign. Pecah menjadi beberapa campaign.",
        MaxRecipientsPerCampaign,
    ))
    return
}
```

#### Task 1.4: Error Logging untuk Ban Signals

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/campaign/service.go` |
| **Perubahan** | Tambah logging untuk error message spesifik yang menandakan ban |
| **Alasan** | Untuk tracking dan debugging |

```go
// Error messages yang menandakan ban
var banSignals = []string{
    "number is not on WhatsApp",
    "account was banned",
    "account banned",
    "too many requests",
    "rate limited",
    "temporarily blocked",
    "unsendable",
}

func isBanSignal(errMsg string) bool {
    msg := strings.ToLower(errMsg)
    for _, signal := range banSignals {
        if strings.Contains(msg, signal) {
            return true
        }
    }
    return false
}
```

---

### Fase 2: Core Protection

**Tujuan:** Implementasi proteksi inti anti-ban  
**Timeline:** 3-5 hari kerja  
**Risiko Implementasi:** MEDIUM

#### Task 2.1: Daily Limit per Device

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/device/model.go`, `backend/internal/campaign/service.go` |
| **Perubahan** | Tambah field `daily_limit` dan `messages_sent_today` di device model |
| **Alasan** | Mencegah number exhaustion dengan batas harian |

**Model Changes:**

```go
// device/model.go
type Device struct {
    // ... existing fields ...
    DailyLimit        int `gorm:"not null;default:50" json:"daily_limit"` // Max pesan per hari
    MessagesSentToday  int `gorm:"not null;default:0" json:"messages_sent_today"`
    LastResetAt       time.Time `gorm:"type:datetime" json:"last_reset_at"`
}
```

**Service Changes:**

```go
// campaign/service.go - ProcessStep
func (s *Service) ProcessStep(ctx context.Context, campaignID uint) error {
    // Cek daily limit sebelum kirim
    device, err := s.repo.GetDeviceByID(c.DeviceID)
    if err != nil {
        return err
    }

    // Reset counter jika hari baru
    now := time.Now()
    if device.LastResetAt.IsZero() || device.LastResetAt.Day() != now.Day() {
        device.MessagesSentToday = 0
        device.LastResetAt = now
        s.repo.UpdateDevice(device)
    }

    // Cek limit
    if device.MessagesSentToday >= device.DailyLimit {
        logger.Warn("campaign.service: daily limit reached",
            zap.Uint("device_id", c.DeviceID),
            zap.Int("limit", device.DailyLimit))
        c.Status = StatusPaused
        c.ErrorMsg = "daily_limit_reached"
        s.repo.Update(c)
        s.enqueueNotification(c.DeviceID, "daily_limit_reached")
        return nil
    }

    // Increment counter setelah sukses kirim
    device.MessagesSentToday++
    s.repo.UpdateDevice(device)

    // ... continue with send logic
}
```

#### Task 2.2: Daily Counter Tracking dengan Redis

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/campaign/service.go` |
| **Perubahan** | Gunakan Redis untuk tracking counter (lebih reliable dari DB) |
| **Alasan** | Redis lebih cepat dan atomic untuk counter |

```go
// Helper function untuk Redis counter
func (s *Service) incrementDailyCounter(deviceID uint) (int, error) {
    key := fmt.Sprintf("device:%d:daily:%s", deviceID, time.Now().Format("2006-01-02"))

    count, err := s.redis.Incr(context.Background(), key).Result()
    if err != nil {
        return 0, err
    }

    // Set expiry 25 jam (untuk handle timezone edge cases)
    s.redis.Expire(context.Background(), key, 25*time.Hour)

    return int(count), nil
}

func (s *Service) getDailyCount(deviceID uint) (int, error) {
    key := fmt.Sprintf("device:%d:daily:%s", deviceID, time.Now().Format("2006-01-02"))
    count, err := s.redis.Get(context.Background(), key).Int()
    if err == redis.Nil {
        return 0, nil
    }
    return count, err
}
```

#### Task 2.3: Ban Signal Detection

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/campaign/service.go` |
| **Perubahan** | Deteksi error message spesifik yang menandakan ban |
| **Alasan** | Bisa trigger auto-pause sebelum ban terjadi |

```go
// Di ProcessStep, setelah sendErr
if sendErr != nil {
    if isBanSignal(sendErr.Error()) {
        logger.Error("campaign.service: BAN SIGNAL DETECTED",
            zap.Uint("campaign_id", campaignID),
            zap.Uint("device_id", c.DeviceID),
            zap.String("phone", r.Phone),
            zap.String("error", sendErr.Error()))

        // Auto-pause campaign
        c.Status = StatusPaused
        c.ErrorMsg = "ban_signal_detected"
        s.repo.Update(c)

        // Send notification
        s.enqueueNotification(c.DeviceID, "ban_signal_detected")

        return fmt.Errorf("ban signal detected, campaign paused")
    }
    // ... handle other errors
}
```

#### Task 2.4: Auto-Pause on Ban Signal

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/campaign/service.go` |
| **Perubahan** | Jika terdeteksi ban signal → auto pause + notifikasi |
| **Alasan** | Mencegah kerusakan lebih lanjut pada nomor |

```go
// Notification helper
func (s *Service) enqueueNotification(deviceID uint, notifType string) {
    payload := fmt.Sprintf(`{"device_id":%d,"type":"%s"}`, deviceID, notifType)
    task := asynq.NewTask("notification:create", []byte(payload))
    s.asynqClient.Enqueue(task)
}
```

#### Task 2.5: Failed Ratio Check

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/campaign/service.go` |
| **Perubahan** | Jika failed > 15% → auto pause campaign |
| **Alasan** | High failure rate menandakan aktivitas mencurigakan |

```go
// Di ProcessStep, setelah update counters
const MaxFailedRatio = 0.15 // 15%

if c.Total > 10 { // Hanya cek jika sudah ada enough data
    totalProcessed := c.Sent + c.Failed
    if totalProcessed > 0 {
        failedRatio := float64(c.Failed) / float64(totalProcessed)
        if failedRatio > MaxFailedRatio {
            logger.Warn("campaign.service: high failed ratio, pausing",
                zap.Uint("campaign_id", campaignID),
                zap.Float64("ratio", failedRatio))

            c.Status = StatusPaused
            c.ErrorMsg = fmt.Sprintf("high_failed_ratio_%.0f%%", failedRatio*100)
            s.repo.Update(c)
            s.enqueueNotification(c.DeviceID, "high_failed_ratio")

            return nil // Stop processing
        }
    }
}
```

---

### Fase 3: Advanced

**Tujuan:** Implementasi proteksi lanjutan untuk penggunaan jangka panjang  
**Timeline:** 5-7 hari kerja  
**Risiko Implementasi:** MEDIUM-HIGH

#### Task 3.1: Token Bucket Rate Limiter

| Detail | Nilai |
|--------|-------|
| **File** | `backend/pkg/ratelimit/ratelimit.go` (new file) |
| **Perubahan** | Implementasi token bucket per device |
| **Alasan** | Memastikan hanya 1 task yang berjalan per delay window |

**New File: `backend/pkg/ratelimit/ratelimit.go`**

```go
package ratelimit

import (
    "context"
    "sync"
    "time"

    "github.com/redis/go-redis/v9"
)

type TokenBucket struct {
    mu          sync.Mutex
    deviceLocks map[uint]*sync.Mutex
    redis       *redis.Client
}

func NewTokenBucket(redisClient *redis.Client) *TokenBucket {
    return &TokenBucket{
        deviceLocks: make(map[uint]*sync.Mutex),
        redis:       redisClient,
    }
}

func (tb *TokenBucket) GetDeviceLock(deviceID uint) *sync.Mutex {
    tb.mu.Lock()
    defer tb.mu.Unlock()

    if _, exists := tb.deviceLocks[deviceID]; !exists {
        tb.deviceLocks[deviceID] = &sync.Mutex{}
    }
    return tb.deviceLocks[deviceID]
}

// WaitForToken waits until a token is available for the device
func (tb *TokenBucket) WaitForToken(ctx context.Context, deviceID uint, minDelay time.Duration) error {
    lock := tb.GetDeviceLock(deviceID)

    lock.Lock()
    defer lock.Unlock()

    // Check Redis for last send time
    key := fmt.Sprintf("device:%d:last_send", deviceID)
    lastSend, err := tb.redis.Get(ctx, key).Time()
    if err != nil && err != redis.Nil {
        return err
    }

    // Calculate required wait time
    waitDuration := minDelay - time.Since(lastSend)
    if waitDuration > 0 {
        select {
        case <-ctx.Done():
            return ctx.Err()
        case <-time.After(waitDuration):
        }
    }

    // Update last send time
    tb.redis.Set(ctx, key, time.Now(), 24*time.Hour)

    return nil
}
```

**Usage in campaign/service.go:**

```go
// Di ProcessStep, sebelum kirim
if err := s.rateLimiter.WaitForToken(ctx, c.DeviceID, time.Duration(c.DelayMin)*time.Second); err != nil {
    return err
}
```

#### Task 3.2: Warmup Schedule

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/device/model.go`, `backend/internal/campaign/service.go` |
| **Perubahan** | Track age device, batasi berdasarkan usia |
| **Alasan** | Nomor baru更需要warmup period |

```go
// device/model.go
type Device struct {
    // ... existing fields ...
    ConnectedAt     time.Time `gorm:"type:datetime" json:"connected_at"` // Tanggal pertama connect
    WarmupLevel     int      `gorm:"not null;default:1" json:"warmup_level"` // 1=new, 2=learning, 3=stable
}

// campaign/service.go
func getWarmupLimit(warmupLevel int, connectedAt time.Time) int {
    daysActive := time.Since(connectedAt).Hours() / 24

    switch {
    case daysActive < 7:
        return 20 // Minggu pertama: max 20 pesan/hari
    case daysActive < 14:
        return 50 // Minggu kedua: max 50 pesan/hari
    case daysActive < 30:
        return 100 // Bulan pertama: max 100 pesan/hari
    default:
        return 200 // Stable: max 200 pesan/hari
    }
}
```

#### Task 3.3: Multi-Device Rotation

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/campaign/service.go` |
| **Perubahan** | Round-robin ke device lain jika limit tercapai |
| **Alasan** | Distribusi load ke beberapa nomor |

```go
func (s *Service) getAvailableDevice(campaignID uint) (*device.Device, error) {
    c, err := s.repo.GetByID(campaignID)
    if err != nil {
        return nil, err
    }

    // Get user's devices
    devices, err := s.repo.GetDevicesByUser(c.UserID)
    if err != nil {
        return nil, err
    }

    // Find first device with available quota
    for _, dev := range devices {
        if dev.Status == device.StatusConnected {
            count, _ := s.getDailyCount(dev.ID)
            if count < dev.DailyLimit {
                return &dev, nil
            }
        }
    }

    // No available device
    return nil, fmt.Errorf("no available device with remaining quota")
}
```

#### Task 3.4: Cooldown Period

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/campaign/service.go` |
| **Perubahan** | Minimum 30 menit antar campaign |
| **Alasan** | Mencegah continuous sending tanpa jeda |

```go
// Di CreateCampaign
func (s *Service) CreateCampaign(input CreateInput) (*Campaign, error) {
    // Cek last campaign cooldown
    lastCampaign, err := s.repo.GetLastCampaignByDevice(input.DeviceID)
    if err == nil && lastCampaign != nil {
        cooldown := time.Since(lastCampaign.UpdatedAt)
        if cooldown < 30*time.Minute {
            return nil, fmt.Errorf("cooldown period: wait %v before creating new campaign",
                (30*time.Minute - cooldown).Round(time.Minute))
        }
    }
    // ... continue
}
```

#### Task 3.5: Geographic Filtering

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/contact/service.go` |
| **Perubahan** | Batasi pesan ke negara tertentu |
| **Alasan** | Beberapa negara lebih berisiko untuk blast |

```go
// contact/service.go
var restrictedCountries = map[string]bool{
    "1":  true,  // USA/Canada - stricter
    "44": true,  // UK
    "49": true,  // Germany
    // Add more as needed
}

func (s *Service) validateRecipientCountry(phone string) error {
    cleanPhone := normalizePhone(phone)
    countryCode := extractCountryCode(cleanPhone)

    if restrictedCountries[countryCode] {
        return fmt.Errorf("country %s is restricted for blast campaigns", countryCode)
    }
    return nil
}
```

---

### Fase 4: Monitoring & Alerting

**Tujuan:** Dashboard dan notifikasi untuk monitoring risiko  
**Timeline:** 2-3 hari kerja  
**Risiko Implementasi:** LOW

#### Task 4.1: Dashboard Warning Widget

| Detail | Nilai |
|--------|-------|
| **File** | `frontend/src/app/dashboard/components/DeviceRiskWidget.tsx` (new) |
| **Perubahan** | Tampilkan status ban risk per device |
| **Alasan** | Visibilitas risiko untuk admin |

**Component Features:**
- Risk level indicator (Low/Medium/High/Critical)
- Daily quota usage bar
- Recent failed ratio
- Last campaign status
- Recommended actions

#### Task 4.2: Notifikasi Ban Risk

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/notification/service.go` |
| **Perubahan** | Alert jika daily limit approaching |
| **Alasan** | Proactive notification untuk admin |

```go
// notification types
const (
    NotifTypeDailyLimitWarning  = "daily_limit_warning"  // 80% reached
    NotifTypeDailyLimitReached  = "daily_limit_reached"  // 100% reached
    NotifTypeBanSignalDetected   = "ban_signal_detected"
    NotifTypeHighFailedRatio     = "high_failed_ratio"
    NotifTypeCampaignPaused      = "campaign_paused"
)
```

#### Task 4.3: Campaign Audit Log

| Detail | Nilai |
|--------|-------|
| **File** | `backend/internal/analytics/service.go` |
| **Perubahan** | Track semua pause/stop karena anti-ban |
| **Alasan** | Audit trail untuk compliance |

```go
type CampaignAuditLog struct {
    ID          uint      `gorm:"primaryKey"`
    CampaignID  uint      `gorm:"index"`
    Action      string    // "paused", "stopped", "completed"
    Reason      string    // "ban_signal", "daily_limit", "user_action"
    Details     string    // JSON details
    CreatedAt   time.Time
}
```

---

## 4. Parameter Konfigurasi

### 4.1 Default Values

| Parameter | Default | Min | Max | Keterangan |
|-----------|---------|-----|-----|------------|
| `ASYNQ_CONCURRENCY` | 3 | 1 | 5 | Concurrent workers |
| `DelayMin` | 10 | 10 | 30 | Minimum delay antar pesan (detik) |
| `DelayMax` | 30 | 20 | 60 | Maximum delay antar pesan (detik) |
| `DailyLimit` | 50 | 20 | 200 | Maksimal pesan per hari per device |
| `MaxRecipientsPerCampaign` | 200 | 50 | 500 | Max recipients per campaign |
| `MaxFailedRatio` | 0.15 | 0.10 | 0.30 | Ratio gagal maksimal sebelum pause |
| `CooldownMinutes` | 30 | 15 | 120 | Cooldown antar campaign |
| `WarmupDays` | 7 | - | - | Hari sebelum naik level warmup |

### 4.2 Warmup Schedule

| Level | Hari Aktif | Daily Limit |
|-------|-----------|------------|
| 1 (New) | 1-7 hari | 20 pesan |
| 2 (Learning) | 8-14 hari | 50 pesan |
| 3 (Stable) | 15-30 hari | 100 pesan |
| 4 (Trusted) | 30+ hari | 200 pesan |

---

## 5. Error Messages & Responses

### 5.1 Ban Signal Errors

| Error Pattern | Severity | Action |
|--------------|----------|--------|
| "number is not on WhatsApp" | MEDIUM | Mark recipient as failed, continue |
| "account was banned" | HIGH | Pause campaign, notify admin |
| "too many requests" | HIGH | Pause campaign, wait 1 hour |
| "rate limited" | HIGH | Pause campaign, wait 30 minutes |
| "temporarily blocked" | HIGH | Pause campaign, notify admin |
| "unsendable" | HIGH | Pause campaign, notify admin |

### 5.2 API Error Responses

```json
// Daily Limit Reached
{
    "success": false,
    "error": "daily_limit_reached",
    "message": "Device has reached daily message limit (50/50). Campaign paused.",
    "data": {
        "device_id": 1,
        "limit": 50,
        "sent": 50,
        "reset_at": "2026-07-20T00:00:00Z"
    }
}

// Ban Signal Detected
{
    "success": false,
    "error": "ban_signal_detected",
    "message": "Ban signal detected from WhatsApp. Campaign paused automatically.",
    "data": {
        "device_id": 1,
        "campaign_id": 5,
        "failed_recipient": "6281234567890",
        "error": "account was banned"
    }
}

// High Failed Ratio
{
    "success": false,
    "error": "high_failed_ratio",
    "message": "Failed ratio exceeded 15%. Campaign paused for safety.",
    "data": {
        "campaign_id": 5,
        "sent": 45,
        "failed": 8,
        "ratio": "17.8%"
    }
}
```

---

## 6. Testing Plan

### 6.1 Unit Testing

| Test Case | Expected Result |
|-----------|----------------|
| Daily limit reached | Campaign pauses, notification sent |
| Ban signal detected | Campaign pauses immediately |
| Failed ratio > 15% | Campaign pauses |
| Cooldown period | Create campaign blocked |
| Warmup level | Correct limit applied |

### 6.2 Integration Testing

| Test Case | Expected Result |
|-----------|----------------|
| Blast 100 messages | All delivered, ~15-20 min duration |
| Concurrent campaign creation | Second blocked by cooldown |
| Device disconnected mid-campaign | Campaign pauses, notification sent |

### 6.3 Manual Testing

| Test Case | Steps |
|-----------|-------|
| Daily limit scenario | Create device, set limit 10, send 11 messages, verify 11th blocked |
| Ban signal simulation | Send to invalid number, verify pause |
| Warmup level transition | Create device, verify limits change after 7 days |

---

## 7. Rollback Plan

### 7.1 Quick Rollback (Fase 1)

Jika ada masalah setelah Fase 1:

```bash
# revert .env
git checkout HEAD -- backend/.env

# atau manual edit
ASYNQ_CONCURRENCY=10
```

### 7.2 Full Rollback (Fase 2+)

```bash
# Revert database migrations
# Hapus field baru dari model

# Revert service changes
git checkout HEAD -- backend/internal/campaign/
```

### 7.3 Emergency Stop

Jika terjadi masalah kritis:

1. Pause semua campaign aktif
2. Set `ASYNQ_CONCURRENCY=0` (temporarily disable processing)
3. Investigate logs
4. Fix dan deploy bertahap

---

## 8. Monitoring Metrics

### 8.1 Key Metrics to Track

| Metric | Target | Alert Threshold |
|--------|--------|----------------|
| Campaign Success Rate | > 95% | < 90% |
| Daily Messages per Device | < Daily Limit | > 80% of limit |
| Failed Ratio per Campaign | < 10% | > 15% |
| Ban Events per Week | 0 | >= 1 |
| Avg Send Duration per Message | 10-30 sec | < 5 sec or > 60 sec |

### 8.2 Dashboard Widgets

1. **Ban Risk Overview** — High-level risk status semua device
2. **Daily Usage Chart** — Penggunaan per device per hari
3. **Campaign Health** — Success/failed ratio per campaign
4. **Alert Feed** — Recent ban risk alerts

---

## 9. Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-07-19 | Initial draft |
| 1.1 | 2026-07-19 | **FULL IMPLEMENTATION COMPLETED** - All 4 phases implemented |

### Implementation Summary (v1.1)

#### ✅ Fase 1: Quick Wins (Completed)
- ASYNQ_CONCURRENCY reduced from 10 to 3
- Delay validation (min 10s, max 60s)
- Max 200 recipients per campaign
- Ban signal detection with auto-pause

#### ✅ Fase 2: Core Protection (Completed)
- Daily limit per device with Redis counter
- Warmup schedule (20→50→100→50 limit based on days connected)
- Failed ratio check (>15% = auto-pause)
- Device fields: DailyLimit, ConnectedAt, WarmupLevel, TotalMessagesSent

#### ✅ Fase 3: Advanced (Completed)
- Token bucket rate limiter (`pkg/ratelimit/ratelimit.go`)
- Cooldown period (30 minutes between campaigns)
- Geographic filtering (restricted + high-risk countries)
- Multi-device rotation helpers

#### ✅ Fase 4: Monitoring & Alerting (Completed)
- Anti-ban notification types (daily_limit_warning, ban_signal_detected, high_failed_ratio, etc.)
- API endpoints (`/api/antiban/overview`, `/api/antiban/devices/:id`)
- AntiBanWidget component for dashboard
- Risk level indicator (low/medium/high/critical)

---

## 10. Approval

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Admin | | | |
| Developer | | | |
| Product Owner | | | |

---

*Dokumen ini adalah rencana implementasi dan dapat berubah sesuai kebutuhan teknis dan bisnis.*
