#!/usr/bin/env bash
# ==============================================================================
# WSS Builder - Auto Deployment Script for VPS
# ==============================================================================
set -e

echo "🚀 Starting WSS Builder Deployment..."

# 1. Cek keberadaan file .env
if [ ! -f .env ]; then
    echo "⚠️  File .env tidak ditemukan! Membuat dari .env.example..."
    cp .env.example .env
    echo "❗ Silakan periksa dan sesuaikan file .env Anda terlebih dahulu."
    echo "   Jalankan: nano .env lalu jalankan kembali script ini."
    exit 1
fi

# 2. Cek Docker & Docker Compose
if ! command -v docker &> /dev/null; then
    echo "❌ Docker belum terinstall. Silakan install Docker terlebih dahulu."
    exit 1
fi

echo "📦 Building & starting containers..."
docker compose pull mysql redis || true
docker compose up -d --build

echo ""
echo "✅ Deployment selesai! Memeriksa status containers:"
docker compose ps

echo ""
echo "🌐 Akses web aplikasi Anda melalui browser di http://<IP_VPS_ANDA>"
echo "ℹ️  Cek log backend dengan: docker compose logs -f app"
