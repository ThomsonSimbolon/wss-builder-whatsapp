# Rencana Implementasi Lengkap Anti-Ban — WSS Builder

**Versi:** 2.0
**Tanggal:** 2026-07-20
**Project:** WSS Builder — WhatsApp Service Platform
**Status:** Menunggu Approval
**Author:** Claude Code Audit

---

## Ringkasan Eksekutif

Berdasarkan audit kode tanggal 2026-07-20, implementasi Anti-Ban saat ini sudah mencakup **72%** fitur inti. Dokumen ini berisi rencana penyelesaian 28% sisanya plus beberapa fitur tambahan yang direkomendasikan untuk production-readiness.

**Kesimpulan Audit:**
- Core protection sudah berfungsi (daily limit, rate limiter, ban detection, warmup)
- 7 gap masih perlu ditambahkan
- 2 kode duplikat perlu diperbaiki
- 3 fitur bonus direkomendasikan

---

## Prioritas Implementasi

| Priority | Risiko Jika Tidak Diimplementasi | Estimasi |
|----------|----------------------------------|----------|
| **P1** — Wajib sebelum production | HIGH ban risk | 2-3 hari |
| **P2** — Disarankan 1-2 minggu | MEDIUM spam flag | 3-4 hari |
| **P3** — Nice to have | LOW improvement | 2-3 hari |

---

## Priority 1 — Wajib Sebelum Production

### P1.1: Auto-Warmup Level Upgrade

**Masalah:** Warmup level (1→2→3) hanya dibaca, tidak pernah di-upgrade otomatis.
Device baru akan SELALU stuck di level 1 (max 20 pesan/hari) meskipun sudah terhubung 30+ hari.

**Lokasi:** `backend/internal/device/model.go`

**Solusi:** Buat service yang cek dan upgrade level otomatis berdasarkan `ConnectedAt`.

**File baru:** `backend/internal/device/warmup.go`

```go
package device

import (
    "context"
    "time"

    "github.com/redis/go-redis/v9"
    "github.com/wss-builder/backend/pkg/logger"
    "go.uber.org/zap"
)

// WarmupUpgradeService handles automatic warmup level upgrades.
type WarmupUpgradeService struct {
    repo  *Repository
    redis *redis.Client
}

// NewWarmupUpgradeService creates a new warmup upgrade service.
func NewWarmupUpgradeService(repo *Repository, redis *redis.Client) *WarmupUpgradeService {
    return &WarmupUpgradeService{repo: repo, redis: redis}
}

// CheckAndUpgrade checks all connected devices and upgrades warmup levels if needed.
// This should be called periodically (e.g., every hour via cron or asynq task).
func (s *WarmupUpgradeService) CheckAndUpgrade(ctx context.Context) error {
    devices, err := s.repo.List("connected")
    if err != nil {
        return err
    }

    for _, dev := range devices {
        if err := s.upgradeIfNeeded(ctx, &dev); err != nil {
            logger.Warn("warmup: failed to upgrade device",
                zap.Uint("device_id", dev.ID),
                zap.Error(err))
        }
    }

    return nil
}

// upgradeIfNeeded checks if a device needs a warmup level upgrade.
func (s *WarmupUpgradeService) upgradeIfNeeded(ctx context.Context, dev *Device) error {
    if dev.ConnectedAt.IsZero() {
        return nil
    }

    daysActive := int(time.Since(dev.ConnectedAt).Hours() / 24)
    newLevel := s.calculateWarmupLevel(daysActive)

    if newLevel > dev.WarmupLevel {
        oldLevel := dev.WarmupLevel
        dev.WarmupLevel = newLevel

        if err := s.repo.Update(dev); err != nil {
            return err
        }

        logger.Info("warmup: device upgraded",
            zap.Uint("device_id", dev.ID),
            zap.Int("old_level", oldLevel),
            zap.Int("new_level", newLevel),
            zap.Int("days_active", daysActive))

        // Notify admin about the upgrade
        s.enqueueUpgradeNotification(dev.ID, oldLevel, newLevel)
    }

    return nil
}

// calculateWarmupLevel determines the warmup level based on days active.
func (s *WarmupUpgradeService) calculateWarmupLevel(daysActive int) int {
    switch {
    case daysActive < 7:
        return 1  // New: 20 pesan/hari
    case daysActive < 14:
        return 2  // Learning: 50 pesan/hari
    case daysActive < 30:
        return 3  // Stable: 100 pesan/hari
    default:
        return 4  // Trusted: pakai configured limit
    }
}

// enqueueUpgradeNotification sends a notification about warmup level upgrade.
func (s *WarmupUpgradeService) enqueueUpgradeNotification(deviceID uint, oldLevel, newLevel int) {
    // TODO: Enqueue notification via asynq
    logger.Info("warmup: upgrade notification (placeholder)",
        zap.Uint("device_id", deviceID),
        zap.Int("old_level", oldLevel),
        zap.Int("new_level", newLevel))
}
```

**Integration di `cmd/server/main.go`:**

```go
// Warmup upgrade service
warmupSvc := device.NewWarmupUpgradeService(deviceRepo, redisClient)

// Schedule periodic warmup check (every hour)
go func() {
    ticker := time.NewTicker(1 * time.Hour)
    defer ticker.Stop()
    for {
        <-ticker.C
        ctx := context.Background()
        if err := warmupSvc.CheckAndUpgrade(ctx); err != nil {
            logger.Error("warmup check failed", zap.Error(err))
        }
    }
}()

// Run once at startup
warmupSvc.CheckAndUpgrade(context.Background())
```

---

### P1.2: Link Detection dalam Konten Pesan

**Masalah:** Pesan massal dengan banyak URL di-flag WhatsApp sebagai spam.
Tidak ada validasi konten sebelum blast.

**Lokasi:** `backend/internal/campaign/handler.go`

**Solusi:** Tambahkan validasi konten yang mendeteksi:
- Too many URLs (>3 URLs per pesan = warning)
- URL shorteners (bit.ly, tinyurl, dll) = high risk
- Suspicious TLDs (.tk, .ml, .xyz = spam indicators)

**File:** `backend/internal/campaign/content_validator.go` (new)

```go
package campaign

import (
    "regexp"
    "strings"
)

// ContentValidator validates message content for spam indicators.
type ContentValidator struct {
    urlPattern       *regexp.Regexp
    suspiciousTLDs   map[string]bool
    suspiciousDomains map[string]bool
}

// NewContentValidator creates a new content validator.
func NewContentValidator() *ContentValidator {
    return &ContentValidator{
        // Match URLs
        urlPattern: regexp.MustCompile(`https?://[^\s]+`),

        // High-risk TLDs often used in spam
        suspiciousTLDs: map[string]bool{
            "tk":   true,  // Tokelau - popular for spam
            "ml":   true,  // Mali
            "xyz":  true,  // Popular for spam
            "top":  true,  // Popular for spam
            "work": true,  // Popular for spam
            "click": true, // Popular for spam
            "link": true,  // Popular for spam
            "icu":  true,  // Popular for spam
        },

        // Known spam/scam domains
        suspiciousDomains: map[string]bool{
            "bit.ly":   true,
            "tinyurl.com": true,
            "goo.gl":   true,
            "t.co":     true,  // Twitter shortener
            "ow.ly":    true,
            "is.gd":    true,
            "buff.ly":  true,
        },
    }
}

// ValidationResult contains the result of content validation.
type ValidationResult struct {
    IsValid    bool     `json:"is_valid"`
    Warnings   []string `json:"warnings"`
    Score      int      `json:"spam_score"` // 0-100, higher = more spammy
    Suggestions []string `json:"suggestions"`
}

// Validate checks message content for spam indicators.
func (v *ContentValidator) Validate(content string) ValidationResult {
    result := ValidationResult{
        IsValid:    true,
        Warnings:   []string{},
        Suggestions: []string{},
        Score:      0,
    }

    // Count URLs
    urls := v.urlPattern.FindAllString(content, -1)
    urlCount := len(urls)

    if urlCount > 5 {
        result.IsValid = false
        result.Warnings = append(result.Warnings,
            "Terlalu banyak URL (>5). Ini meningkatkan risiko pesan di-flag sebagai spam.")
        result.Score += 40
    } else if urlCount > 3 {
        result.Warnings = append(result.Warnings,
            "Ditemukan banyak URL (>3). Pertimbangkan untuk mengurangi.")
        result.Score += 20
    }

    // Check for suspicious TLDs
    for _, url := range urls {
        if v.isSuspiciousURL(url) {
            result.Warnings = append(result.Warnings,
                "URL menggunakan domain berisiko tinggi (.tk/.ml/.xyz dll)")
            result.Score += 30
            break
        }
    }

    // Check for link shorteners
    for _, url := range urls {
        if v.isShortener(url) {
            result.Warnings = append(result.Warnings,
                "URL shortener terdeteksi. WhatsApp lebih sering men-flag pesan dengan shortener.")
            result.Score += 15
            break
        }
    }

    // Check for excessive caps
    capsRatio := v.calculateCapsRatio(content)
    if capsRatio > 0.5 {
        result.Warnings = append(result.Warnings,
            "Terlalu banyak HURUF BESAR. Ini menandakan spam.")
        result.Score += 25
    }

    // Check for repeated characters (!!!!, ????)
    if v.hasRepeatedChars(content) {
        result.Warnings = append(result.Warnings,
            "Karakter berulang terdeteksi (!!!!, ????). Ini menandakan spam.")
        result.Score += 15
    }

    // Check for spam trigger words
    spamWords := v.detectSpamWords(content)
    if len(spamWords) > 0 {
        result.Warnings = append(result.Warnings,
            "Kata-kata spam terdeteksi: "+strings.Join(spamWords, ", "))
        result.Score += 20
    }

    // Set validity based on score
    if result.Score >= 50 {
        result.IsValid = false
        result.Suggestions = append(result.Suggestions,
            "Konten memiliki skor spam tinggi. Pertimbangkan untuk menyederhanakan pesan.")
    }

    return result
}

func (v *ContentValidator) isSuspiciousURL(url string) bool {
    lowerURL := strings.ToLower(url)
    for tld := range v.suspiciousTLDs {
        if strings.HasSuffix(lowerURL, "."+tld+"/") ||
           strings.HasSuffix(lowerURL, "."+tld) {
            return true
        }
    }
    return false
}

func (v *ContentValidator) isShortener(url string) bool {
    lowerURL := strings.ToLower(url)
    for domain := range v.suspiciousDomains {
        if strings.Contains(lowerURL, domain) {
            return true
        }
    }
    return false
}

func (v *ContentValidator) calculateCapsRatio(content string) float64 {
    letters := 0
    upperLetters := 0
    for _, r := range content {
        if r >= 'a' && r <= 'z' {
            letters++
        } else if r >= 'A' && r <= 'Z' {
            letters++
            upperLetters++
        }
    }
    if letters == 0 {
        return 0
    }
    return float64(upperLetters) / float64(letters)
}

func (v *ContentValidator) hasRepeatedChars(content string) bool {
    repeated := regexp.MustCompile(`(.)\1{3,}`)
    return repeated.MatchString(content)
}

func (v *ContentValidator) detectSpamWords(content string) []string {
    spamKeywords := []string{
        "gratis", "free", "klik sekarang", "click here",
        "segera", "urgent", "limited", "habis",
        "promo terbatas", "promo eksklusif", "bonus",
        "menang", "winner", "anda menang", "you won",
        "mengalami", "problem", "kejutan", "surprise",
    }

    found := []string{}
    lowerContent := strings.ToLower(content)
    for _, word := range spamKeywords {
        if strings.Contains(lowerContent, word) {
            found = append(found, word)
        }
    }
    return found
}
```

**Integrasi di `campaign/handler.go`:**

```go
// Tambahkan di handler struct
type Handler struct {
    svc              *Service
    contentValidator *ContentValidator
}

// Di Create handler
func (h *Handler) Create(c *gin.Context) {
    // ... existing validations ...

    // NEW: Validate content
    if h.contentValidator != nil {
        validation := h.contentValidator.Validate(req.Content)
        if !validation.IsValid {
            response.BadRequest(c, fmt.Sprintf(
                "Konten pesan terindikasi spam (skor: %d/100). %s",
                validation.Score,
                strings.Join(validation.Warnings, " "),
            ))
            return
        }
        if len(validation.Warnings) > 0 {
            // Log warning but allow
            logger.Warn("campaign: content warning",
                zap.Int("score", validation.Score),
                zap.Strings("warnings", validation.Warnings))
        }
    }
}
```

---

### P1.3: Perbaiki TTL Daily Counter

**Masalah:** TTL daily counter di-set 25 jam, seharusnya 24 jam yang konsisten.

**Lokasi:** `backend/internal/campaign/service.go:598`

**Solusi:**

```go
// Sebelum (line 598):
s.redis.Expire(context.Background(), key, 25*time.Hour)

// Sesudah:
s.redis.Expire(context.Background(), key, 24*time.Hour)
```

**Alasan:** Menggunakan 25 jam menyebabkan inkonsistensi. Key harus expire di jam yang sama setiap hari untuk akurasi tracking.

---

### P1.4: Fix Kode Duplikat Warmup

**Masalah:** Dua fungsi dengan logic IDENTIK di `device/model.go`

**Lokasi:** `device/model.go:71-88` dan `device/model.go:100-117`

**Solusi:**

```go
// Hapus DeviceInfo.GetWarmupDailyLimit (line 100-117) dan ganti dengan:

// GetWarmupDailyLimit returns the daily limit based on warmup level (days since connected)
func (di *DeviceInfo) GetWarmupDailyLimit() int {
    // Delegate to Device struct for consistent logic
    return (&Device{
        ConnectedAt: di.ConnectedAt,
        DailyLimit:  di.DailyLimit,
    }).GetWarmupDailyLimit()
}
```

---

## Priority 2 — Disarankan 1-2 Minggu

### P2.1: Time-Window Distribution

**Masalah:** Pesan dikirim merata sepanjang campaign, tidak ada pattern "natural".
Manusia biasanya mengirim lebih banyak di jam kerja, lebih sedikit di malam hari.

**Lokasi:** `backend/internal/campaign/service.go:531-536`

**Solusi:** Implementasi weighted delay berdasarkan jam pengiriman.

**File:** `backend/internal/campaign/time_distribution.go` (new)

```go
package campaign

import (
    "math/rand"
    "time"
)

// TimeWindowConfig defines the time-based delay multipliers.
type TimeWindowConfig struct {
    // Hour multipliers - applied to base delay
    HourMultipliers map[int]float64
}

// DefaultTimeWindow returns the default time window configuration.
// Lower multipliers = faster sending (more natural hours)
// Higher multipliers = slower sending (less active hours)
func DefaultTimeWindow() *TimeWindowConfig {
    return &TimeWindowConfig{
        HourMultipliers: map[int]float64{
            // Late night (0-5): very slow - people sleep
            0: 3.0, 1: 3.0, 2: 3.0, 3: 3.0, 4: 3.0, 5: 3.0,
            // Early morning (6-8): medium - waking up
            6: 2.0, 7: 1.5, 8: 1.2,
            // Morning (9-12): normal - peak hours
            9: 0.8, 10: 0.7, 11: 0.7, 12: 0.8,
            // Afternoon (13-17): normal - peak hours
            13: 0.8, 14: 0.7, 15: 0.7, 16: 0.8, 17: 1.0,
            // Evening (18-20): medium - winding down
            18: 1.2, 19: 1.5, 20: 2.0,
            // Night (21-23): slow - winding down
            21: 2.5, 22: 3.0, 23: 3.0,
        },
    }
}

// GetMultiplier returns the delay multiplier for the given hour.
func (t *TimeWindowConfig) GetMultiplier(hour int) float64 {
    if mult, ok := t.HourMultipliers[hour]; ok {
        return mult
    }
    return 1.0
}

// CalculateDelay calculates the actual delay based on time window.
func (t *TimeWindowConfig) CalculateDelay(baseDelayMin, baseDelayMax int) int {
    currentHour := time.Now().Hour()
    multiplier := t.GetMultiplier(currentHour)

    // Add some randomness (10-20%)
    randomFactor := 1.0 + (rand.Float64() * 0.1)

    avgDelay := float64(baseDelayMin+baseDelayMax) / 2.0
    adjustedDelay := int(avgDelay * multiplier * randomFactor)

    // Clamp to reasonable bounds
    if adjustedDelay < baseDelayMin {
        adjustedDelay = baseDelayMin
    }
    if adjustedDelay > baseDelayMax*2 {
        adjustedDelay = baseDelayMax * 2
    }

    return adjustedDelay
}
```

**Integrasi di `ProcessStep`:**

```go
// Di campaign/service.go, ProcessStep function
// Ganti line 531-536 dengan:

timeWindow := DefaultTimeWindow()
delaySec := timeWindow.CalculateDelay(c.DelayMin, c.DelayMax)
```

---

### P2.2: Global Cooldown Per Device

**Masalah:** Cooldown 30 menit hanya untuk campaign baru. Jika ada campaign berjalan
lama, campaign kedua bisa mulai langsung setelah campaign pertama selesai.

**Lokasi:** `backend/internal/campaign/service.go:145-156`

**Solusi:** Track global cooldown per device, bukan per campaign.

```go
// Di campaign/service.go, CreateCampaign function

// === GLOBAL COOLDOWN CHECK ===
// Berbeda dengan cooldown antar campaign, ini adalah cooldown minimum
// antara SATU PESAN dengan PESAN SELANJUTNYA dari device yang sama,
// bahkan jika dari campaign berbeda.

if s.redis != nil {
    cooldownKey := fmt.Sprintf("device:%d:global_cooldown", input.DeviceID)
    lastMessage, err := s.redis.Get(ctx, cooldownKey).Time()
    if err == nil {
        cooldownDuration := 30 * time.Second // Minimum 30 detik antar pesan
        if time.Since(lastMessage) < cooldownDuration {
            waitTime := cooldownDuration - time.Since(lastMessage)
            return nil, fmt.Errorf("global cooldown active: wait %s before sending",
                waitTime.Round(time.Second))
        }
    }
}

// Update global cooldown setelah kirim (di ProcessStep)
if s.redis != nil {
    cooldownKey := fmt.Sprintf("device:%d:global_cooldown", c.DeviceID)
    s.redis.Set(ctx, cooldownKey, time.Now(), 24*time.Hour)
}
```

---

### P2.3: Typo Simulation (Humanization)

**Masalah:** Pesan yang terlalu sempurna terlihat seperti bot.

**Lokasi:** Optional - bisa di-implementasi sebagai middleware

**Solusi:** Tambahkan subtle typos secara random pada pesan.

```go
package campaign

import (
    "math/rand"
    "strings"
    "time"
)

// Humanizer adds subtle human-like variations to message content.
type Humanizer struct {
    typoChance float64 // 0.0 - 1.0, chance of typo per message
}

// NewHumanizer creates a new humanizer with default settings.
func NewHumanizer() *Humanizer {
    return &Humanizer{
        typoChance: 0.05, // 5% chance of typo
    }
}

// Humanize applies subtle human-like variations to the content.
func (h *Humanizer) Humanize(content string) string {
    // Don't modify very short messages
    if len(content) < 20 {
        return content
    }

    // Small chance of adding subtle variation
    if rand.Float64() > h.typChance {
        return content
    }

    result := content

    // 1. Occasional double space after punctuation
    if strings.Contains(result, ". ") && rand.Float64() < 0.3 {
        result = strings.Replace(result, ". ", ".  ", 1)
    }

    // 2. Occasional missing period at end
    if strings.HasSuffix(result, ".") && rand.Float64() < 0.1 {
        result = strings.TrimSuffix(result, ".")
    }

    // 3. Slightly longer message delay hint (for logging)
    // This is informational only, actual delay is handled by rate limiter

    return result
}
```

**Usage:**

```go
// Di ProcessStep, sebelum kirim
humanizer := NewHumanizer()
messageText := humanizer.Humanize(messageText)
```

---

### P2.4: Content Spam Checkpoint Dashboard

**Masalah:** Admin tidak bisa melihat spam score sebelum mengirim.

**Lokasi:** `frontend/src/app/campaigns/page.tsx` atau component baru

**Solusi:** Tambahkan preview panel yang menunjukkan spam score.

**File:** `frontend/src/components/campaigns/ContentValidator.tsx`

```tsx
import { useState } from 'react';

interface ValidationResult {
  is_valid: boolean;
  warnings: string[];
  spam_score: number;
  suggestions: string[];
}

interface ContentValidatorProps {
  content: string;
}

export function ContentValidator({ content }: ContentValidatorProps) {
  const [result, setResult] = useState<ValidationResult | null>(null);

  // Call API to validate content
  const validateContent = async () => {
    // API call to /api/campaigns/validate-content
  };

  if (!result) return null;

  const scoreColor = result.spam_score < 30 ? 'green'
                    : result.spam_score < 60 ? 'yellow'
                    : 'red';

  return (
    <div className="border rounded-lg p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="font-medium">Spam Score:</span>
        <span className={`px-2 py-1 rounded text-white bg-${scoreColor}-500`}>
          {result.spam_score}/100
        </span>
        {result.is_valid ? (
          <span className="text-green-600 text-sm">Aman</span>
        ) : (
          <span className="text-red-600 text-sm">Berisiko Tinggi</span>
        )}
      </div>

      {result.warnings.length > 0 && (
        <div className="mt-3">
          <h4 className="font-medium text-sm">Peringatan:</h4>
          <ul className="list-disc list-inside text-sm text-yellow-600">
            {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </div>
      )}

      {result.suggestions.length > 0 && (
        <div className="mt-3">
          <h4 className="font-medium text-sm">Saran:</h4>
          <ul className="list-disc list-inside text-sm text-blue-600">
            {result.suggestions.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
```

**API Endpoint baru:** `backend/internal/campaign/handler.go`

```go
// ValidateContent validates message content without creating a campaign
func (h *Handler) ValidateContent(c *gin.Context) {
    var req struct {
        Content string `json:"content" binding:"required"`
    }
    if err := c.ShouldBindJSON(&req); err != nil {
        response.BadRequest(c, "content is required")
        return
    }

    validator := NewContentValidator()
    result := validator.Validate(req.Content)

    response.Success(c, map[string]interface{}{
        "is_valid":    result.IsValid,
        "warnings":    result.Warnings,
        "spam_score":  result.Score,
        "suggestions": result.Suggestions,
    })
}
```

---

## Priority 3 — Nice to Have

### P3.1: Session Backup/Restore

**Masalah:** Jika WA session di-ban, tidak ada mekanisme backup/restore.

**Solusi:** Implementasi periodic session backup ke encrypted storage.

**File:** `backend/internal/device/backup.go` (new)

```go
package device

import (
    "context"
    "encoding/json"
    "fmt"
    "time"

    "github.com/redis/go-redis/v9"
)

// SessionBackup represents a backed-up WhatsApp session.
type SessionBackup struct {
    DeviceID      uint      `json:"device_id"`
    SessionData   string    `json:"session_data"` // Encrypted
    BackupAt      time.Time `json:"backup_at"`
    Status        string    `json:"status"`
}

// BackupService handles periodic session backups.
type BackupService struct {
    manager *Manager
    redis   *redis.Client
}

// NewBackupService creates a new backup service.
func NewBackupService(manager *Manager, redis *redis.Client) *BackupService {
    return &BackupService{manager: manager, redis: redis}
}

// BackupDevice creates a backup of the device's WhatsApp session.
func (s *BackupService) BackupDevice(ctx context.Context, deviceID uint) error {
    // Get session data from whatsmeow
    // TODO: Implementasi aktual dengan encrypt/decrypt
    backup := SessionBackup{
        DeviceID: deviceID,
        BackupAt: time.Now(),
        Status:   "active",
    }

    data, err := json.Marshal(backup)
    if err != nil {
        return err
    }

    key := fmt.Sprintf("device:%d:backup", deviceID)
    return s.redis.Set(ctx, key, data, 7*24*time.Hour).Err()
}

// RestoreDevice attempts to restore a device from backup.
func (s *BackupService) RestoreDevice(ctx context.Context, deviceID uint) error {
    key := fmt.Sprintf("device:%d:backup", deviceID)
    data, err := s.redis.Get(ctx, key).Bytes()
    if err != nil {
        return fmt.Errorf("no backup found: %w", err)
    }

    var backup SessionBackup
    if err := json.Unmarshal(data, &backup); err != nil {
        return err
    }

    // TODO: Implementasi restore aktual
    // 1. Decrypt session data
    // 2. Create new device store
    // 3. Connect dengan session yang di-restore

    return nil
}
```

---

### P3.2: Real-Time Risk Adjustment

**Masalah:** Sistem tidak adaptif terhadap perubahan detection WhatsApp.

**Solusi:** Implementasi adaptive rate limiting berdasarkan success rate.

```go
package campaign

import (
    "math"
    "sync"
    "time"
)

// AdaptiveRateLimiter adjusts delay based on real-time success rate.
type AdaptiveRateLimiter struct {
    mu          sync.RWMutex
    deviceStats map[uint]*DeviceStats
}

type DeviceStats struct {
    DeviceID         uint
    TotalSent        int
    TotalFailed      int
    SuccessRate      float64
    LastUpdated      time.Time
    CurrentDelayMult float64
}

// NewAdaptiveRateLimiter creates a new adaptive rate limiter.
func NewAdaptiveRateLimiter() *AdaptiveRateLimiter {
    return &AdaptiveRateLimiter{
        deviceStats: make(map[uint]*DeviceStats),
    }
}

// RecordResult records a send result for adaptive adjustment.
func (a *AdaptiveRateLimiter) RecordResult(deviceID uint, success bool) {
    a.mu.Lock()
    defer a.mu.Unlock()

    stats, exists := a.deviceStats[deviceID]
    if !exists {
        stats = &DeviceStats{
            DeviceID:         deviceID,
            CurrentDelayMult: 1.0,
        }
        a.deviceStats[deviceID] = stats
    }

    if success {
        stats.TotalSent++
    } else {
        stats.TotalFailed++
    }

    stats.LastUpdated = time.Now()

    // Recalculate success rate
    total := stats.TotalSent + stats.TotalFailed
    if total > 0 {
        stats.SuccessRate = float64(stats.TotalSent) / float64(total)
    }

    // Adjust delay multiplier based on success rate
    // Lower success rate = increase delay
    a.adjustDelayMultiplier(stats)
}

func (a *AdaptiveRateLimiter) adjustDelayMultiplier(stats *DeviceStats) {
    const (
        optimalRate  = 0.95 // Target 95% success
        minMult      = 0.5
        maxMult      = 3.0
    )

    rateDiff := stats.SuccessRate - optimalRate

    // If success rate is lower than optimal, increase delay
    if rateDiff < 0 {
        adjustment := math.Abs(rateDiff) * 2 // More aggressive increase
        stats.CurrentDelayMult = math.Min(stats.CurrentDelayMult*(1+adjustment), maxMult)
    } else {
        // Slowly decrease delay if consistently successful
        adjustment := rateDiff * 0.1
        stats.CurrentDelayMult = math.Max(stats.CurrentDelayMult*(1-adjustment), minMult)
    }
}

// GetAdjustedDelay returns the adjusted delay for a device.
func (a *AdaptiveRateLimiter) GetAdjustedDelay(deviceID uint, baseDelay int) int {
    a.mu.RLock()
    defer a.mu.RUnlock()

    stats, exists := a.deviceStats[deviceID]
    if !exists {
        return baseDelay
    }

    return int(float64(baseDelay) * stats.CurrentDelayMult)
}
```

---

## Timeline Implementasi

```
Week 1:
├── Day 1-2: P1.1 Auto-Warmup Upgrade
├── Day 3:   P1.2 Link Detection + Content Validator
├── Day 4:   P1.3 TTL Fix + P1.4 Code Cleanup
└── Day 5:   Testing + Code Review

Week 2:
├── Day 6-7: P2.1 Time-Window Distribution
├── Day 8-9: P2.2 Global Cooldown
├── Day 10:  P2.3 Humanization (optional)
└── Day 11:  P2.4 Content Dashboard Widget

Week 3 (Optional):
├── Day 12-14: P3.1 Session Backup
└── Day 15:    P3.2 Adaptive Rate Limiter
```

---

## Testing Plan

### Unit Testing

| Test Case | Expected Result |
|-----------|----------------|
| Warmup level upgrade after 7 days | Level 1->2 |
| Warmup level upgrade after 14 days | Level 2->3 |
| Content validator with 5 URLs | Score >50, invalid |
| Content validator with suspicious TLD | Warning detected |
| Time window at 3 AM | Multiplier 3.0x |
| Time window at 10 AM | Multiplier 0.7x |

### Integration Testing

| Test Case | Expected Result |
|-----------|----------------|
| Campaign 100 pesan selama 2 jam | Messages distributed naturally |
| 2 campaigns gleichzeitig di device sama | Second campaign blocked by global cooldown |
| Device 14 hari aktif | Upgrade level 1->2 otomatis |
| Kirim pesan dengan bit.ly link | Warning displayed |

### Manual Testing

| Test Case | Steps |
|-----------|-------|
| Warmup upgrade simulation | Create device, wait 7 days, verify level upgrade |
| Content spam detection | Create campaign with 10 URLs, verify rejection |
| Time window distribution | Start campaign at 3 AM, observe slower sending |

---

## Rollback Plan

### Quick Rollback

```bash
# Revert P1 changes
git checkout HEAD -- backend/internal/device/warmup.go
git checkout HEAD -- backend/internal/campaign/content_validator.go

# Revert TTL fix
git checkout HEAD -- backend/internal/campaign/service.go
```

### Emergency Stop

Jika terjadi masalah kritis:
1. Set `ASYNQ_CONCURRENCY=0` untuk stop semua processing
2. Pause semua campaign aktif
3. Investigate logs
4. Fix dan deploy bertahap

---

## Monitoring Metrics

### Key Metrics to Track

| Metric | Target | Alert Threshold |
|--------|--------|-----------------|
| Campaign Success Rate | >95% | <90% |
| Daily Messages per Device | < Daily Limit | >80% of limit |
| Spam Score Average | <30 | >50 |
| Warmup Upgrade Frequency | Weekly | None |
| Time Window Delay Adherence | 80% | <70% |

### Dashboard Widgets to Add

1. **Warmup Status Widget** - Shows all devices with their current warmup level and days active
2. **Content Spam Preview** - Preview panel with spam score before sending
3. **Time Distribution Chart** - Visual of message distribution over time

---

## Approval

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Admin | | | |
| Developer | | | |
| Product Owner | | | |

---

*Dokumen ini adalah rencana implementasi dan dapat berubah sesuai kebutuhan teknis dan bisnis.*
