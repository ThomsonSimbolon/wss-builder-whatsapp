# Panduan Menjalankan Redis dan Backend (WSS Backend)

Dokumen ini menjelaskan langkah-langkah untuk menjalankan **Redis** (sebagai message broker untuk Asynq) dan **Backend Go application** di terminal Anda.

---

## Prasyarat (Prerequisites)
Sebelum memulai, pastikan Anda telah menginstal:
1. **Go 1.25+** (untuk menjalankan backend).
2. **Docker Desktop** (opsional, jika ingin menjalankan database & Redis lewat Docker).

---

## Bagian 1: Menjalankan Redis

Terdapat dua cara untuk menjalankan Redis pada sistem Windows Anda:

### Cara A: Menggunakan Docker Compose (Direkomendasikan)
Jika Anda menggunakan Docker, Anda bisa menjalankan Redis dan database MySQL secara bersamaan di latar belakang.

1. Buka Terminal / PowerShell di **root folder project** (`d:\wss-builder`).
2. Jalankan perintah berikut untuk mengaktifkan kontainer Redis dan MySQL:
   ```bash
   docker compose up redis mysql -d
   ```
   *Catatan:*
   - Flag `-d` (detached mode) akan menjalankan kontainer di background sehingga terminal tetap bisa digunakan.
   - Redis akan berjalan di port `6379`.
   - MySQL akan berjalan di port `3306`.

### Cara B: Menggunakan Local Executable (Tanpa Docker)
Repository ini sudah menyediakan executable Redis lokal khusus untuk OS Windows di dalam folder `backend/scratch/redis-local/`.

* **Jika menggunakan Command Prompt (CMD) / PowerShell**:
  1. Buka terminal di dalam folder `backend`:
     ```cmd
     cd backend
     ```
  2. Jalankan berkas batch:
     ```cmd
     start-redis.bat
     ```

* **Jika menggunakan Git Bash (MINGW64)**:
  Karena Git Bash bertingkah seperti shell Linux, Anda harus menambahkan `./` di depan berkas script atau memanggil executable-nya secara langsung:
  ```bash
  # Opsi 1: Menjalankan file batch dengan awalan ./
  ./start-redis.bat

  # Opsi 2: Menjalankan langsung executable Redis
  ./scratch/redis-local/redis-server.exe
  ```

Jangan tutup terminal ini selama Anda mengembangkan aplikasi agar koneksi Redis tetap terhubung.

---

## Bagian 2: Persiapan Database MySQL
Sebelum menjalankan backend untuk pertama kali, pastikan database target sudah dibuat di MySQL Anda.

Jika menggunakan MySQL dari Docker Compose:
1. Hubungkan ke MySQL (Password root default adalah `secret`):
   ```bash
   mysql -h localhost -u root -psecret
   ```
2. Jalankan perintah SQL berikut untuk membuat database:
   ```sql
   CREATE DATABASE wa_service CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

---

## Bagian 3: Menjalankan Backend Go

Aplikasi backend ini dirancang agar server HTTP (Gin) dan worker antrean (Asynq) berjalan dalam **satu proses yang sama** (single binary). Jadi Anda hanya perlu menjalankan satu perintah saja.

### 1. Konfigurasi Environment File (`.env`)
Pastikan file `.env` sudah ada di dalam folder `backend`. Jika belum ada, buat salinannya dari `.env.example`:
```bash
cd backend
copy .env.example .env
```
Periksa kembali konfigurasi Redis dan MySQL di dalam `.env` agar sesuai dengan setup Anda:
```dotenv
DB_HOST=localhost
DB_PORT=3306
DB_NAME=wa_service
DB_USER=root
DB_PASSWORD=      # Sesuaikan password jika menggunakan server lokal (kosongkan jika default/Docker)

REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
```

### 2. Jalankan Server Backend
1. Buka terminal baru dan masuk ke folder `backend`:
   ```bash
   cd backend
   ```
2. Jalankan aplikasi menggunakan perintah `go run`:
   ```bash
   go run ./cmd/server
   ```
3. Server akan melakukan inisiasi komponen:
   - Membaca konfigurasi `.env`.
   - Melakukan koneksi ke MySQL dan Redis.
   - Menjalankan **AutoMigrate** (otomatis membuat tabel database yang dibutuhkan).
   - Melakukan seed user default (`admin@example.com`, `cs@example.com`, dsb.).
   - Menjalankan background worker server (Asynq).
   - Menjalankan HTTP API server pada **`http://localhost:8080`**.

---

## Bagian 4: Verifikasi Server

Untuk memastikan backend telah berjalan dengan sukses:
1. Buka browser atau gunakan curl untuk mengakses endpoint health check:
   - URL: **`http://localhost:8080/health`**
2. Jika berhasil, Anda akan menerima respon JSON seperti berikut:
   ```json
   {
     "env": "development",
     "service": "wss-backend",
     "status": "ok"
   }
   ```

---

## Ringkasan Perintah Cepat (Quick Cheatsheet)

| Komponen | Perintah | Folder Kerja | Keterangan |
| :--- | :--- | :--- | :--- |
| **Redis (Docker)** | `docker compose up redis -d` | `d:\wss-builder` | Menjalankan Redis di container |
| **Redis (Local)** | `start-redis.bat` atau `./start-redis.bat` | `d:\wss-builder\backend` | Menjalankan Redis lokal (.exe) |
| **MySQL (Docker)** | `docker compose up mysql -d` | `d:\wss-builder` | Menjalankan MySQL di container |
| **Backend APP** | `go run ./cmd/server` | `d:\wss-builder\backend` | Menjalankan API + Asynq Worker |
