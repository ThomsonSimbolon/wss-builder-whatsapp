# Panduan Lengkap: Outbound Media Engine & Multi-Device Rotation (WSS Builder)

Dokumen ini berisi panduan teknis, arsitektur, dan cara penggunaan dua fitur utama terbaru pada **WSS Builder (WhatsApp Service Platform)**:
1. **Outbound Media Engine (Pengiriman Gambar & File di Shared Inbox & Campaign Blast)**
2. **Multi-Device Rotation & Quota-Aware Load Balancing pada Campaign Blast**

---

## 📸 Bagian 1: Outbound Media Engine

### 1. Arsitektur & Cara Kerja
WhatsApp menggunakan enkripsi End-to-End (E2E) dan Content Delivery Network (CDN) internal. Untuk mengirim media via `whatsmeow`:
1. File diunggah ke endpoint backend WSS Builder `POST /api/v1/media/upload`.
2. Backend memvalidasi ekstensi dan MIME type, membatasi ukuran maksimal (25 MB), lalu menyimpannya di direktori `./uploads/` dengan nama file unik anti-kolisi.
3. Saat dikirim (baik via Shared Inbox maupun Campaign Blast):
   * Worker Asynq atau Campaign Engine membaca byte file lokal (atau mengunduh dari remote URL jika file eksternal).
   * File di-upload ke WhatsApp Media Server via `client.Upload(ctx, data, waMediaType)`.
   * Whatsmeow menyusun pesan proto E2E WhatsApp yang relevan:
     * `waE2E.ImageMessage` untuk foto/gambar (JPG, PNG, WebP).
     * `waE2E.DocumentMessage` untuk dokumen (PDF, Word, Excel, ZIP).
     * `waE2E.AudioMessage` untuk voice note atau rekaman audio (MP3, OGG, WAV).
     * `waE2E.VideoMessage` untuk video (MP4, MKV).
   * Pesan E2E dikirim ke JID penerima beserta caption teks.

---

### 2. Spesifikasi API Media

#### A. Upload Media File
* **Endpoint:** `POST /api/v1/media/upload`
* **Content-Type:** `multipart/form-data`
* **Form Field:** `file` (Binary)
* **Response Contoh:**
```json
{
  "success": true,
  "data": {
    "url": "/uploads/1744829283_a1b2c3d4.pdf",
    "filename": "brosur-promo-lebaran.pdf",
    "mimetype": "application/pdf",
    "size": 1542030,
    "type": "document"
  }
}
```

#### B. Mengirim Media di Shared Inbox
* **Endpoint:** `POST /api/v1/inbox/:id/messages`
* **Body JSON:**
```json
{
  "body": "Berikut brosur promo katalog terbaru kami kak!",
  "type": "document",
  "mediaUrl": "/uploads/1744829283_a1b2c3d4.pdf"
}
```

#### C. Mengirim Media di Campaign Blast
* **Endpoint:** `POST /api/v1/campaigns`
* **Body JSON:**
```json
{
  "name": "Promo Diskon Akhir Pekan",
  "deviceId": 1,
  "content": "Halo {{name}}, nikmati diskon spesial produk kami berikut ini!",
  "mediaType": "image",
  "mediaUrl": "/uploads/1744829283_banner.jpg",
  "delayMin": 5,
  "delayMax": 15,
  "recipients": [
    { "phone": "+6281234567890", "name": "Budi Santoso" }
  ]
}
```

---

### 3. Panduan Penggunaan di Frontend Dashboard

#### Shared Inbox
1. Buka menu **Inbox** (`/inbox`).
2. Pilih salah satu percakapan chat.
3. Klik ikon **Paperclip (Klip Kertas)** di samping kiri kolom chat composer.
4. Pilih file gambar, PDF, audio, atau video dari komputer Anda.
5. Lampiran akan muncul sebagai preview chip di atas composer. Tulis caption jika diinginkan, lalu tekan tombol **Kirim**.
6. Bubble chat akan menampilkan preview gambar, pemutar audio/video bawaan, atau link unduh dokumen.

#### Campaign Blast
1. Buka menu **Campaigns** (`/campaigns`) dan klik **+ Buat Campaign**.
2. Selesaikan **Langkah 1 (Detail Campaign)**.
3. Pada **Langkah 2 (Konten Pesan)**:
   * Masukkan teks pesan kampanye (mendukung variabel `{{name}}`).
   * Pada bagian **Lampiran Media (Opsional)**, klik kotak dropzone lampiran untuk memilih file gambar/brosur.
   * Preview thumbnail, nama file, ukuran, dan tombol hapus file akan muncul otomatis.
4. Lanjutkan ke **Langkah 3 (Penerima)** dan simpan/ajukan kampanye.

---

## 🔄 Bagian 2: Multi-Device Rotation (Anti-Ban Load Balancing)

### 1. Konsep & Arsitektur
Fitur ini memecah beban pengiriman ribuan pesan massal ke beberapa perangkat WhatsApp secara otomatis dan dinamis (*dynamic load balancing*):
* **Quota-Aware Selection:** Tidak sekadar round-robin buta. Engine selalu memprioritaskan perangkat WhatsApp aktif yang memiliki **sisa kuota harian terbesar** (`available = daily_limit - daily_sent`).
* **Respect Warmup Level:** Perangkat baru (Level 1: 20/hari) tidak akan dibebani berlebih dibanding perangkat lama yang sudah *mature* (Level 3: hingga 200/hari).
* **Isolated Rate Limiting:** Token bucket rate limiter berjalan per perangkat, mencegah banjir pesan serentak di satu nomor.
* **Auto-Fallback & Fault Tolerance:** Jika salah satu nomor di pool rotasi terputus atau mencapai batas harian, sistem otomatis mengalihkan pengiriman ke nomor lain yang masih memiliki kuota tanpa mematikan kampanye secara tiba-tiba.
* **Recipient Device Audit:** Setiap kontak di tabel `campaign_recipients` mencatat `device_id` yang digunakan untuk mengirim pesan tersebut.

---

### 2. Spesifikasi API Rotasi

#### A. Cek Status Rotasi & Kuota Perangkat
* **Endpoint:** `GET /api/v1/campaigns/rotation`
* **Response Contoh:**
```json
{
  "success": true,
  "data": [
    {
      "device_id": 1,
      "name": "CS Utama WhatsApp",
      "phone": "+6281122334455",
      "status": "connected",
      "warmup_level": 3,
      "daily_sent": 14,
      "daily_limit": 100,
      "available": 86,
      "usage_percent": 14.0
    },
    {
      "device_id": 2,
      "name": "Marketing Backup",
      "phone": "+6281299887766",
      "status": "connected",
      "warmup_level": 2,
      "daily_sent": 8,
      "daily_limit": 50,
      "available": 42,
      "usage_percent": 16.0
    }
  ]
}
```

#### B. Membuat Campaign dengan Multi-Device Rotation
* **Endpoint:** `POST /api/v1/campaigns`
* **Parameter Rotasi:**
  * `rotateDevices`: `true`
  * `devicePool`: `"1,2"` *(string ID dipisahkan koma, atau kosongkan untuk rotasi semua perangkat terhubung)*.
* **Payload Contoh:**
```json
{
  "name": "Broadcast Promo Ramadhan",
  "rotateDevices": true,
  "devicePool": "1,2",
  "content": "Halo kak {{name}}, selamat menunaikan ibadah puasa!",
  "delayMin": 8,
  "delayMax": 20,
  "recipients": [
    { "phone": "+6281234567890", "name": "Budi" },
    { "phone": "+6281298765432", "name": "Siti" }
  ]
}
```

---

### 3. Panduan Penggunaan di Frontend Dashboard

1. Buka menu **Campaigns** (`/campaigns`) lalu klik tombol **+ Buat Campaign**.
2. Pada **Langkah 1 (Detail)**:
   * Isi nama kampanye.
   * Aktifkan toggle **"Aktifkan Rotasi Multi-Device (Anti-Ban)"**.
   * Daftar seluruh perangkat WhatsApp yang sedang terhubung akan muncul, lengkap dengan:
     * Nama & Nomor WhatsApp.
     * Level Warmup Anti-Ban (`Lv. 1`, `Lv. 2`, `Lv. 3`).
     * Sisa kuota pesan hari ini (`available / limit`).
   * Centang perangkat yang ingin Anda masukkan ke dalam pool rotasi, atau biarkan default untuk menggunakan semua perangkat aktif.
   * Tentukan rentang jeda acak (contoh: Min 8 detik, Max 20 detik).
3. Lanjutkan ke Langkah 2 & 3 seperti biasa dan simpan kampanye.
4. **Monitoring Live:**
   * Di daftar kartu kampanye, akan muncul lencana **Rotasi Multi-Device**.
   * Pada panel detail kanan (*Live Recipients Status*), tiap baris penerima yang berhasil terkirim akan menampilkan badge perangkat pengirim (contoh: `Dev #1`, `Dev #2`).

---

## 🛡️ Best Practice Anti-Ban Saat Blast Pesan
1. **Gunakan Rotasi Multi-Device:** Sebarkan penerima ke 2-4 nomor WhatsApp agar batas limit harian tiap nomor tidak cepat habis.
2. **Patuhi Batas Warmup:** Nomor baru (berusia <7 hari) memiliki limit 20 pesan/hari; jangan dipaksa mengirim ratusan pesan dalam sehari.
3. **Variasikan Jeda Waktu:** Gunakan jeda minimum 8-15 detik antar pesan.
4. **Gunakan Personalisasi:** Selalu sertakan tag `{{name}}` agar isi pesan tidak terdeteksi identik oleh filter spam WhatsApp.
