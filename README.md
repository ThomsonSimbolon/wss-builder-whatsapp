<p align="center">
  <img src="frontend/public/logo.png" alt="WSS Builder Logo" width="180"/>
</p>

<h1 align="center">WSS Builder — WhatsApp Service Platform</h1>

<p align="center">
  A premium, high-performance monorepo featuring a <b>Go REST API Backend</b> and a modern <b>Next.js 15 Frontend</b> designed for WhatsApp customer service automation, shared team inbox, agent routing, and WhatsApp client management.
</p>

---

## 🏗️ Repository Architecture

This repository is organized as a monorepo containing the following components:

* 📁 **[backend/](file:///d:/wss-builder/backend)**: Go REST API service powering the platform. Built with **Gin, GORM, whatsmeow, and Asynq**.
* 📁 **[frontend/](file:///d:/wss-builder/frontend)**: Next.js 15 Web Application providing a responsive, dashboard user interface. Built with **React 19, Redux Toolkit, and TailwindCSS**.
* 📁 **[docs/](file:///d:/wss-builder/docs)** & **[docs-prd/](file:///d:/wss-builder/docs-prd)**: PRD documentation, system specifications, and step-by-step guides.

---

## ⚡ Quick Start (Local Setup)

To get both the backend and frontend up and running locally, follow these steps:

### Prerequisites
Make sure you have the following installed on your machine:
- **Go 1.25+**
- **Node.js 18+** & `npm`
- **Docker & Docker Compose**

---

### Step 1: Spin up Databases (MySQL & Redis)
From the project root directory, run Docker Compose to start MySQL and Redis:
```bash
docker compose up mysql redis -d
```
*Note: MySQL starts on port `3306` and Redis starts on port `6379`.*

---

### Step 2: Set up & Run the Backend
1. Navigate into the backend directory and copy the environment template:
   ```bash
   cd backend
   cp .env.example .env
   ```
2. Configure the database credentials, token secrets, and APP port inside `backend/.env`.
3. Create the database inside MySQL if this is the first run:
   ```sql
   CREATE DATABASE wa_service CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
4. Run the Go backend server:
   ```bash
   go run ./cmd/server
   ```
   *The API will start running at [http://localhost:8080/api/v1](http://localhost:8080/api/v1).*
   *For detailed info, check the **[Backend README](file:///d:/wss-builder/backend/README.md)**.*

---

### Step 3: Set up & Run the Frontend
1. Navigate to the frontend directory and copy the environment template:
   ```bash
   cd ../frontend
   cp .env.example .env
   ```
2. Make sure the API base URL is pointing to the backend:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Run the development server:
   ```bash
   npm run dev
   ```
   *The frontend dashboard will be available at [http://localhost:3000](http://localhost:3000).*
   *For detailed info, check the **[Frontend README](file:///d:/wss-builder/frontend/README.md)**.*

---

## 🐳 Docker Deployment (Full Stack)

If you prefer to run the entire backend stack (excluding the frontend dev server) using Docker:

```bash
# Build and run backend, mysql, and redis
docker compose up --build
```

---

## 📚 Detailed Documentation

* 📖 **[Backend Details & API Schema](file:///d:/wss-builder/backend/README.md)**: Explore the endpoint table, authentication flow, asynq workers list, and validation payloads.
* 🚀 **[Panduan Outbound Media & Multi-Device Rotation](file:///d:/wss-builder/docs/PANDUAN_FITUR_MEDIA_DAN_ROTASI.md)**: Panduan teknis lengkap pengiriman media (gambar, dokumen, audio, video) dan sistem rotasi perangkat anti-ban.
* 🖥️ **[Frontend Architecture](file:///d:/wss-builder/frontend/README.md)**: Explore the UI components structure, state store slices, and RTK query APIs.
* 📘 **[Terminal Execution Guide](file:///d:/wss-builder/docs/run-guide.md)**: Step-by-step instructions on troubleshooting Redis, SQLite, and whatsmeow connections.
