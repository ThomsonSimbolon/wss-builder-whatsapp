# Panduan Lanjutan Deployment & CI/CD — WSS Builder (VPS Biznet)

Dokumen ini mencatat status terakhir deployment dan panduan langkah demi langkah untuk melanjutkan setup CI/CD dan operasional server VPS Biznet.

---

## 1. Ringkasan Status Terakhir

* **Server VPS**: Biznet Gio / Cloud (`root@coderstech4`)
* **Lokasi Project**: `/var/www/wss-builder`
* **Domain Produksi**: `codebuy.web.id` & `www.codebuy.web.id`
* **Docker Stack**:
  * Frontend (Next.js Standalone): `127.0.0.1:3100` (`wss-frontend`)
  * Backend Go API & Asynq Worker: `127.0.0.1:8080` (`wss-app`)
  * Database MySQL 8.0: Internal Docker Network (`wss-mysql`)
  * Cache & Queue Redis 7: Internal Docker Network (`wss-redis`)
* **Konfigurasi AI Assistant (Gemini)**:
  * Menggunakan endpoint resmi Google AI Studio:
    * `GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`
    * `GEMINI_MODEL=gemini-2.5-flash`
    * `GEMINI_API_KEY`: API Key Free dari Google AI Studio

---

## 2. Langkah Melanjutkan Setup CI/CD (GitHub Actions)

Workflow otomatis sudah siap di `.github/workflows/deploy.yml`. Untuk mengaktifkannya, selesaikan konfigurasi SSH Key berikut:

### Langkah A: Generate SSH Key di VPS
Jalankan perintah ini di terminal VPS Anda (`root@coderstech4:~#`):

```bash
# 1. Buat key pair ed25519 khusus untuk GitHub Actions (tanpa passphrase)
ssh-keygen -t ed25519 -N "" -f ~/.ssh/github_actions

# 2. Daftarkan public key ke daftar yang diizinkan login
cat ~/.ssh/github_actions.pub >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
chmod 700 ~/.ssh

# 3. Tampilkan private key di layar
cat ~/.ssh/github_actions
```

### Langkah B: Daftarkan Secrets di GitHub
1. Buka browser ke: `https://github.com/ThomsonSimbolon/wss-builder-whatsapp`
2. Klik tab **Settings** ➔ **Secrets and variables** ➔ **Actions**.
3. Pastikan secret-secret berikut sudah terdaftar:

| Secret Name | Value |
| :--- | :--- |
| `VPS_HOST` | IP Publik VPS Anda (misal: `103.x.x.x` atau `codebuy.web.id`) |
| `VPS_USERNAME` | `root` |
| `VPS_SSH_KEY` | Salin seluruh teks output `cat ~/.ssh/github_actions` (dari `-----BEGIN OPENSSH PRIVATE KEY-----` sampai `-----END OPENSSH PRIVATE KEY-----`) |
| `VPS_PORT` | `22` |

> *Catatan: Jika sebelumnya memasukkan `VPS_PASSWORD`, Anda bisa tetap menyimpannya atau menggantinya dengan `VPS_SSH_KEY` (direkomendasikan).*

### Langkah C: Tes Re-run CI/CD
1. Di GitHub, buka tab **Actions**.
2. Klik workflow **Deploy to VPS Biznet** yang sebelumnya gagal.
3. Klik tombol **Re-run all jobs** di pojok kanan atas.
4. Perhatikan proses deployment sampai selesai dengan tanda centang hijau `✅`.

---

## 3. Konfigurasi Nginx Host & SSL (Jika Belum Selesai)

Jika domain `codebuy.web.id` belum aktif mengarah ke Docker:

### 1. Buat Virtual Host Nginx
```bash
nano /etc/nginx/sites-available/codebuy.web.id
```

Tempelkan konfigurasi berikut:
```nginx
server {
    listen 80;
    server_name codebuy.web.id www.codebuy.web.id;

    client_max_body_size 50M;

    # WhatsApp Real-time SSE Stream
    location /api/v1/events/stream {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding off;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

    # Backend API & Health Check
    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 60s;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }

    location /health {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # Frontend Next.js Standalone
    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 2. Aktifkan dan Pasang SSL Let's Encrypt
```bash
ln -s /etc/nginx/sites-available/codebuy.web.id /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx

# Pasang SSL Otomatis
certbot --nginx -d codebuy.web.id -d www.codebuy.web.id
```

---

## 4. Akun Default untuk Login Pertama Kali

Setelah aplikasi aktif di `https://codebuy.web.id`:
* **URL**: `https://codebuy.web.id`
* **Email**: `admin@example.com`
* **Password**: `admin123`
*(Disarankan segera mengubah password di profil setelah login).*

---

## 5. Perintah Berguna di Server VPS

```bash
# Cek status container
docker compose ps

# Cek log backend Go & whatsmeow
docker compose logs -f app

# Cek log frontend Next.js
docker compose logs -f frontend

# Restart tanpa hapus database & sesi WA
docker compose restart app frontend
```

---

## 6. Troubleshooting CI/CD & Tips Server VPS

### A. Jika Build Frontend Gagal dengan Pesan "Killed" / Exit Code 137 (Kurang RAM)
Next.js build (`npm run build`) membutuhkan RAM cukup besar. Jika VPS Biznet Anda memiliki RAM 2GB, aktifkan Swap Memory (2GB - 4GB) di VPS agar build tidak terhenti oleh Out-Of-Memory (OOM):

```bash
# Cek apakah swap sudah aktif
free -m

# Jika swap masih 0 MB, buat swap 2 GB:
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile

# Jadikan swap permanen setelah reboot
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### B. Menjalankan CI/CD Secara Manual (On-Demand)
Selain otomatis berjalan saat `git push origin main`, Anda juga dapat memicu deploy manual kapan saja:
1. Buka repository di browser ➔ Masuk ke tab **Actions**.
2. Pilih workflow **Deploy to VPS Biznet** di sisi kiri.
3. Klik tombol **Run workflow** ➔ Pilih branch `main` ➔ Klik **Run workflow**.

### C. Memeriksa Log Deploy Jika Gagal
1. Klik run workflow yang berwarna merah di tab **Actions**.
2. Klik job **Continuous Deployment**.
3. Buka step yang gagal untuk melihat baris error detailnya.
