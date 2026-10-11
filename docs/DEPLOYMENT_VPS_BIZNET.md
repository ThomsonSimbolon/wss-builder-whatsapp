# Panduan Lengkap Deployment Production WSS Builder ke VPS Biznet

Panduan ini memandu Anda langkah demi langkah untuk melakukan deployment aplikasi **WhatsApp Service (WSS Builder)** ke server VPS Biznet (Biznet Gio / Biznet Cloud VPS) menggunakan arsitektur **Docker & Docker Compose**.

---

## 1. Arsitektur Produksi

Seluruh layanan berjalan di dalam container Docker yang terisolasi dan saling terhubung melalui private bridge network `wss-net`:

```
Internet (Port 80/443)
       │
       ▼
┌──────────────────────────────────────────────┐
│  Nginx Reverse Proxy & SSL Gateway (wss-nginx)│
│  - Port 80 & 443                             │
│  - Proxy buffering off untuk SSE /events/stream│
│  - Client max body size 50M (Import Kontak)  │
└──────┬───────────────────────────────┬───────┘
       │                               │
       │ (Path: /)                     │ (Path: /api/*, /health)
       ▼                               ▼
┌─────────────────────────┐    ┌─────────────────────────┐
│ Next.js Frontend        │    │ Go Backend (wss-app)    │
│ (wss-frontend)          │    │ - Gin HTTP Server       │
│ - Node 20 Standalone    │    │ - Asynq Worker Engine   │
│ - Port 3000 (Internal)  │    │ - whatsmeow WhatsApp DB │
└─────────────────────────┘    └──────┬────────────┬─────┘
                                      │            │
                         ┌────────────┘            └───────────┐
                         ▼                                     ▼
             ┌─────────────────────────┐           ┌─────────────────────────┐
             │ MySQL 8.0 (wss-mysql)   │           │ Redis 7 (wss-redis)     │
             │ Volume: mysql_data      │           │ Volume: redis_data      │
             └─────────────────────────┘           └─────────────────────────┘
```

> [!IMPORTANT]
> **Aman Berdampingan dengan Project Laravel**:
> Container WSS Builder sudah diatur agar **TIDAK MENGGANGGU** project Laravel Anda:
> - MySQL & Redis WSS Builder berjalan di jaringan internal Docker saja (tanpa bind port 3306/6379 ke host), sehingga tidak bentrok dengan database Laravel.
> - Frontend WSS di-bind ke port lokal `127.0.0.1:3100`, dan Backend Go ke `127.0.0.1:8080`.
> - Nginx bawaan VPS cukup ditambahkan 1 file konfigurasi VirtualHost baru untuk subdomain (misal `wss.domainanda.com`).
> - Data sesi WhatsApp (`whatsmeow.db`) disimpan permanen di Docker Volume `backend_data`.

---

## 2. Persiapan Server VPS Biznet

Spesifikasi VPS minimum yang disarankan:
- **OS**: Ubuntu 22.04 LTS / 24.04 LTS (atau Debian 12)
- **CPU**: 2 vCPU
- **RAM**: Minimal 2 GB (Disarankan 4 GB untuk build Next.js)
- **Disk**: 20 GB+ SSD

### Langkah 2.1: Update Server & Install Docker

Masuk ke VPS via SSH:
```bash
ssh root@IP_VPS_BIZNET_ANDA
```

Jalankan perintah berikut untuk menginstall Docker dan Docker Compose plugin:
```bash
# Update package
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y curl git ufw ca-certificates gnupg

# Install Docker Engine resmi
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Verifikasi instalasi Docker
docker --version
docker compose version
```

### Langkah 2.2: Setup Firewall (UFW)
Buka port HTTP (80), HTTPS (443), dan SSH (22):
```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

---

## 3. Clone Repository & Konfigurasi Lingkungan

### Langkah 3.1: Masuk ke Direktori Project
```bash
cd /opt
# Clone repo Anda (atau upload project Anda ke server)
git clone <URL_REPO_GITHUB_ANDA> wss-builder
cd wss-builder
```

### Langkah 3.2: Konfigurasi File `.env`
Salin template konfigurasi produksi:
```bash
cp .env.example .env
nano .env
```

Sesuaikan parameter berikut:
1. **`CORS_ALLOWED_ORIGINS`**:
   Masukkan domain Anda atau IP VPS Anda, misalnya:
   ```env
   CORS_ALLOWED_ORIGINS=http://IP_VPS_ANDA,https://wss.domainanda.com
   ```
2. **`DB_PASSWORD` & `MYSQL_ROOT_PASSWORD`**:
   Buat password database yang kuat dan unik.
3. **`JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`**:
   Harus minimal 32 karakter unik. Anda bisa generate dengan:
   ```bash
   openssl rand -hex 32
   ```
4. **`GEMINI_API_KEY`**:
   Masukkan API key AI Anda jika menggunakan fitur AI Assistant.

---

## 4. Menjalankan Deployment

Jalankan seluruh stack container di background:
```bash
docker compose up -d --build
```

Docker akan mengompilasi binary Go backend dan build Next.js frontend standalone, kemudian menjalankan seluruh layanan.

### Cek Status Container:
```bash
docker compose ps
```
Pastikan semua container (`wss-nginx`, `wss-frontend`, `wss-app`, `wss-mysql`, `wss-redis`) berstatus **Up (healthy)**.

### Cek Log Aplikasi:
```bash
# Log Backend Go & WhatsApp Engine:
docker compose logs -f app

# Log Frontend Next.js:
docker compose logs -f frontend

# Log Nginx:
docker compose logs -f nginx
```

Buka browser Anda dan akses:
```
http://IP_VPS_BIZNET_ANDA
```

---

## 5. Konfigurasi Domain & SSL Gratis (Let's Encrypt / HTTPS)

Jika Anda sudah mengarahkan domain (misal: `wss.domainanda.com`) ke IP VPS Biznet Anda via DNS A Record:

1. Install Certbot di VPS:
   ```bash
   sudo apt-get install -y certbot
   ```
2. Matikan sementara container Nginx agar Certbot dapat memverifikasi port 80:
   ```bash
   docker compose stop nginx
   ```
3. Generate sertifikat SSL:
   ```bash
   sudo certbot certonly --standalone -d wss.domainanda.com
   ```
4. Aktifkan konfigurasi SSL Nginx:
   - Salin file template:
     ```bash
     cp docker/nginx/nginx.ssl.conf.template docker/nginx/nginx.conf
     ```
   - Edit `docker/nginx/nginx.conf` dan ganti `YOUR_DOMAIN_HERE` dengan nama domain Anda (`wss.domainanda.com`).
   - Mount folder sertifikat Let's Encrypt di `docker-compose.yml` pada service `nginx`:
     ```yaml
     volumes:
       - ./docker/nginx/nginx.conf:/etc/nginx/nginx.conf:ro
       - /etc/letsencrypt:/etc/letsencrypt:ro
     ```
5. Jalankan kembali Nginx:
   ```bash
   docker compose up -d nginx
   ```

Aplikasi Anda kini sudah aktif dengan HTTPS aman (`https://wss.domainanda.com`).

---

## 6. Prosedur Maintenance & Update Kode (Redeploy)

Ketika ada update kode baru di repo:
```bash
git pull origin main
docker compose build frontend app
docker compose up -d --no-deps frontend app
```
Sesi WhatsApp dan data MySQL Anda akan tetap aman dan tidak terhapus selama proses update.

---

## 7. Backup & Restore Data

1. **Backup MySQL Database**:
   ```bash
   docker exec -t wss-mysql mysqldump -u root -p$(grep MYSQL_ROOT_PASSWORD .env | cut -d '=' -f2) wa_service > backup_wa_service_$(date +%F).sql
   ```
2. **Backup WhatsApp Session SQLite**:
   ```bash
   docker run --rm -v wss-builder_backend_data:/data -v $(pwd):/backup alpine tar czvf /backup/whatsmeow_backup_$(date +%F).tar.gz /data
   ```
