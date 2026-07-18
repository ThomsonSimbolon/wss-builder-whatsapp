# WSS Frontend — WhatsApp Service Platform UI

Responsive Dashboard Web Application built with **Next.js 15 (App Router) + React 19 + Redux Toolkit + TailwindCSS + Axios**.

---

## Features

- **Authentication & RBAC:** Auth state managed via Redux, with support for Admin and Customer Service (CS) views.
- **Shared Inbox:** Real-time chats, assignment to agents, resolution, and messaging.
- **Device Management:** Register slots, trigger QR code logins, monitor connection status.
- **Contact & Customer Management:** CRUD, CSV/Excel imports/exports, customer mapping.
- **Analytics & Reporting:** Visual indicators for chats, devices, response rates, and activities.
- **Team Management:** Invite/manage users and set roles.

---

## Quick Start

### Prerequisites
- Node.js 18+ (Node 20+ recommended)
- npm or yarn

### 1. Configure

Make sure you have the environment variables set up:
```bash
cd frontend
cp .env.example .env
```

Ensure `NEXT_PUBLIC_API_URL` points to your backend instance:
```env
NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Run Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the application.

### 4. Build for Production
```bash
npm run build
npm run start
```

---

## Project Structure

```
frontend/
├── public/                 # Static assets (logos, icons)
├── src/
│   ├── app/                # Next.js 15 App Router pages & layouts
│   │   ├── dashboard/      # Main application dashboard
│   │   ├── login/          # Auth screen
│   │   ├── contacts/       # Contact CRUD
│   │   ├── teams/          # User and team management
│   │   └── analytics/      # Performance reporting
│   ├── components/         # Reusable UI elements (Button, Modal, Card, Sidebar)
│   ├── providers/          # React Context Providers (AuthBootstrap, Redux)
│   ├── store/              # Redux Toolkit state management
│   │   ├── slices/         # Redux Slices (auth, ui, etc.)
│   │   └── api/            # RTK Query API slices (dashboardApi, userApi, etc.)
│   └── utils/              # Helper functions (helpers, formatters)
├── tailwind.config.ts      # Tailwind styling configurations
└── tsconfig.json           # TypeScript configuration
```
