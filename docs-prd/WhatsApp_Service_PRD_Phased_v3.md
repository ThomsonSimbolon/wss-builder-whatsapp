# WhatsApp Service Platform PRD
Version: 3.3 Final (Production Ready — Phase 1 MVP Confirmed)

> **Legenda Fase:**
> 🟢 **MVP** — Wajib ada di rilis pertama (validasi ide inti)
> 🟡 **Phase 2** — Menyusul setelah MVP tervalidasi (penguatan operasional)
> 🔴 **Phase 3** — Enterprise scale-up (kematangan & skala penuh)

> **Perubahan dari v3.0:**
> 1. **HRD** sekarang punya widget monitoring nyata di MVP ("Team Activity Overview") — bukan menunggu KPI Center Phase 3. Widget ini memakai data yang *sudah ada* sejak MVP (jumlah pesan, response time, jumlah kontak per Marketing/CS), jadi HRD tidak login ke layar kosong di hari pertama.
> 2. **Dashboard Marketing** diselaraskan jadi 🟢 MVP (sebelumnya ada kontradiksi: sidebar bilang Phase 2, permission matrix bilang MVP).
>
> **Perubahan v3.1 → v3.2:**
> 3. **Catatan HRD** ditambahkan ke Team Activity Overview 🟢 MVP — HRD kini punya satu aksi nyata (bukan cuma lihat data), berupa catatan internal ke tim/individu, tanpa workflow approval formal (itu tetap 🔴 Phase 3).
> 4. **Relasi Team Management vs User Management** diperjelas di Business Rules — HRD mengelompokkan user yang sudah dibuat Admin ke dalam tim, bukan membuat user baru.

---

## 1. Product Vision
Membangun platform WhatsApp Service enterprise yang mendukung operasional Admin, HRD, Marketing, dan Customer Service melalui satu sistem terintegrasi dengan Shared Inbox, Campaign Management, Contact Management, Ticketing, Analytics, Automation, dan Device Management.

---

# 2. Roles

RBAC penuh untuk 4 role sudah diimplementasikan di backend sejak awal. Modul/fitur pendukung tiap role tetap dibangun bertahap sesuai fase, tapi **setiap role kini punya minimal satu flow fungsional nyata sejak MVP**:

## Admin ✅ Diimplementasikan
Mengelola sistem, user, device, keamanan, konfigurasi, audit, monitoring, API dan infrastruktur.
**Flow MVP:** Kelola user & device, pantau session, terima notifikasi sistem.

## Customer Service ✅ Diimplementasikan
Mengelola percakapan pelanggan, ticket, follow-up, SLA, quick reply dan customer profile.
**Flow MVP:** Terima chat di Shared Inbox → balas pakai Quick Reply → catat profil customer.

## Marketing ✅ Diimplementasikan
Mengelola kontak, segmentasi, template pesan, campaign, blast dan analitik pemasaran.
**Flow MVP:** Import Contacts → buat Template → kirim pesan manual satu-per-satu → pantau Dashboard sederhana (jumlah kontak, jumlah pesan terkirim).

## HRD ✅ Diimplementasikan
Mengelola operasional tim, monitoring kinerja, approval campaign, distribusi pekerjaan, KPI dan laporan.
**Flow MVP:** Lihat Dashboard & Team Activity Overview (jumlah pesan masuk/keluar per tim, response time rata-rata, aktivitas login device) — monitoring dasar sebelum KPI Center penuh hadir di Phase 3.

> **Status akhir seluruh role di MVP:** Admin ✅, CS ✅, Marketing ✅ (siapkan data → kirim manual → lihat dashboard), HRD ✅ (monitoring dasar berbasis data yang sudah dihasilkan role lain) — **keempat role kini punya minimal satu flow fungsional nyata sejak rilis pertama, tanpa ada yang login ke layar kosong.**

---

# 3. Sidebar Menu

## Admin
- Dashboard 🟢 MVP
- User Management 🟢 MVP
- Device Management 🟢 MVP
- Session Management 🟢 MVP
- Notifications 🟢 MVP
- Roles & Permissions 🟡 Phase 2
- Message Queue 🟡 Phase 2
- Monitoring 🟡 Phase 2
- Team Management 🔴 Phase 3
- Analytics 🔴 Phase 3
- Reports 🔴 Phase 3
- Audit Logs 🔴 Phase 3
- API & Webhook 🔴 Phase 3
- Settings 🔴 Phase 3

## Customer Service
- Dashboard 🟢 MVP
- Shared Inbox 🟢 MVP
- Customers 🟢 MVP
- Quick Reply 🟢 MVP
- Notifications 🟢 MVP
- Tickets ✅ Selesai (Phase 1)
- Follow Up 🟡 Phase 2
- Customer Notes 🔴 Phase 3
- Performance 🔴 Phase 3

## Marketing
- Contacts 🟢 MVP
- Templates 🟢 MVP
- Send Message (manual, satu per satu) 🟢 MVP
- Dashboard (sederhana: jumlah kontak & pesan terkirim) 🟢 MVP ← *diselaraskan dari v3.0*
- Notifications 🟢 MVP
- Campaigns 🟢 MVP
- Contact Groups 🔴 Phase 3
- Segments 🔴 Phase 3
- Blast History 🔴 Phase 3
- Scheduler 🔴 Phase 3
- Analytics 🔴 Phase 3
- Reports 🔴 Phase 3

## HRD
- Dashboard 🟢 MVP
- Team Activity Overview (monitoring dasar) 🟢 MVP ← *baru, mengisi gap di v3.0*
- Catatan HRD (catatan internal ke tim/individu, di dalam Team Activity Overview) 🟢 MVP ← *baru di v3.2*
- Team Management (mengelompokkan user ke tim) 🟢 MVP
- Contacts 🔴 Phase 3
- Customers 🔴 Phase 3
- Campaign Approval 🔴 Phase 3
- Shared Inbox 🔴 Phase 3
- Tickets 🔴 Phase 3
- Calendar 🔴 Phase 3
- Analytics 🔴 Phase 3
- KPI Center 🔴 Phase 3
- Reports 🔴 Phase 3
- Notifications 🔴 Phase 3

---

## 3.1 Ringkasan Sidebar per Role — Kondisi Saat Ini (🟢 MVP)

> Ini adalah menu yang **benar-benar tampil dan bisa dipakai** sejak rilis pertama (bukan sekadar muncul di sidebar tapi datanya kosong). Menu lain di luar daftar ini masih ada di dokumen (Section 3 lengkap) namun berstatus 🟡 Phase 2 / 🔴 Phase 3.

### Admin
- Dashboard
- User Management
- Device Management
- Session Management
- Notifications

### Customer Service
- Dashboard
- Shared Inbox
- Customers
- Quick Reply
- Notifications

### Marketing
- Contacts
- Templates
- Send Message (manual, satu per satu)
- Dashboard (sederhana: total kontak, total pesan terkirim, template terpakai)
- Notifications

### HRD
- Dashboard
- Team Activity Overview (monitoring dasar: pesan masuk/keluar, response time per CS, aktivitas Marketing, status device) + **Catatan HRD** (tambah catatan internal ke tim/individu — read + satu aksi ringan, bukan lagi read-only murni)
- Team Management (mengelompokkan user yang sudah dibuat Admin ke dalam tim — bukan membuat user baru)

**Catatan:** Keempat role di atas masing-masing sudah punya minimal satu flow end-to-end yang bisa dijalankan sejak MVP, sejalan dengan kriteria Definition of Done di Section 11. Khusus HRD, sejak v3.2 sudah punya satu aksi nyata (Catatan HRD), bukan cuma observer pasif.

---

# 4. Core Modules

1. Authentication 🟢 MVP
2. Dashboard (Admin/CS/Marketing/HRD, versi sederhana per role) 🟢 MVP
3. User Management 🟢 MVP
4. Device Management 🟢 MVP
5. Session Management 🟢 MVP
6. Contact Management 🟢 MVP
7. Shared Inbox 🟢 MVP
8. Customer Management 🟢 MVP
9. RBAC ✅ Diimplementasikan lebih awal (lihat Section 2)
10. Message Templates 🟢 MVP (termasuk Send Message manual)
11. Ticket Management ✅ Selesai (Phase 1)
12. Quick Reply 🟢 MVP
13. Notification Center 🟢 MVP
14. Team Activity Overview + Catatan HRD (monitoring dasar & catatan internal untuk HRD) 🟢 MVP ← *baru*
15. Team Management (pengelompokan user ke tim) 🟢 MVP
16. Media Library 🟡 Phase 2
17. Campaign Management 🟢 MVP — FULLY IMPLEMENTED
18. Blast Engine 🟢 MVP — FULLY IMPLEMENTED
19. Calendar & Follow Up 🔴 Phase 3
20. Analytics & KPI Center 🔴 Phase 3
21. Reports 🔴 Phase 3
22. Audit Logs 🔴 Phase 3
23. API & Webhook 🔴 Phase 3
24. Settings 🔴 Phase 3
25. AI Assistant (Roadmap) 🔴 Phase 3
26. Workflow Automation (Roadmap) 🔴 Phase 3

---

# 5. Feature Details

## Authentication 🟢 MVP
- Login
- Logout
- Refresh Token
- Forgot Password
- Session Management
- Optional 2FA — 🟡 Phase 2

## User & Team
- CRUD User (khusus Admin) 🟢 MVP
- Reset Password (khusus Admin) 🟢 MVP
- CRUD Team oleh HRD — dasar: nama tim & pengelompokan anggota dari user yang sudah dibuat Admin 🟢 MVP ← *dimajukan dari Phase 3, karena HRD butuh objek "tim" untuk dipantau sejak MVP. HRD **tidak** membuat/menghapus user, hanya mengelompokkan (lihat Business Rules Section 7)*
- Suspend User 🟡 Phase 2
- Assign Role 🟡 Phase 2
- Struktur Team lanjutan (hierarki, sub-tim) 🔴 Phase 3

## Device 🟢 MVP
- QR Login
- Logout
- Restart Session
- Connection Status
- Health Monitoring 🟡 Phase 2
- Battery Status 🟡 Phase 2
- Backup Session 🔴 Phase 3

## Contacts
- Import Excel/CSV 🟢 MVP
- Export 🟢 MVP
- Tags ✅ Selesai (Phase 3)
- Blacklist ✅ Selesai (Phase 3)
- Favorites ✅ Selesai (Phase 3)
- Groups 🔴 Phase 3
- Segments 🔴 Phase 3
- Merge 🔴 Phase 3

## Customers 🟢 MVP
- Customer Profile
- Interaction History
- Customer Timeline ✅ Selesai (Phase 2)
- Notes ✅ Selesai (Phase 2)
- Labels 🔴 Phase 3

## Send Message — Marketing (Manual) 🟢 MVP
- Kirim satu pesan langsung ke satu kontak dari daftar Contacts, memakai Template yang sudah dibuat
- **Batasan sengaja:** tanpa antrian massal, tanpa scheduling, tanpa rate-limiting otomatis — satu kirim = satu aksi manual oleh user Marketing
- Blast (kirim massal dengan queue & rate limit) tetap 🔴 Phase 3

## Marketing Dashboard (sederhana) 🟢 MVP ← *baru diselaraskan*
- Total kontak
- Total pesan terkirim (manual)
- Template terpakai
- *(Bukan analitik performa/delivery rate — itu tetap 🔴 Phase 3)*

## Campaign 🟢 MVP — Fully Implemented
- Draft, Schedule, Run, Pause, Resume, Cancel, Duplicate, Archive ✅
- Blast Engine with queue and retry ✅
- Campaign targeting via recipient list ✅
- Progress tracking (sent/failed) ✅

> Note: Campaign Approval workflow (HRD must approve before run) is 🔴 Phase 3.

## Blast 🔴 Phase 3
- Queue, Retry, Rate Limit, Anti Ban, Simulation, Progress

## Shared Inbox
- Assigned 🟢 MVP
- Unassigned 🟢 MVP
- Search 🟢 MVP
- Filters ✅ Selesai (Phase 2)
- Archived 🔴 Phase 3

## Conversation
- Reply 🟢 MVP
- Attachments 🟢 MVP
- Response Time Tracking 🟢 MVP (dasar SLA, juga jadi sumber data Team Activity Overview HRD)
- Internal Note ✅ Selesai (Phase 2)
- Mention 🟡 Phase 2
- Pin Chat 🟡 Phase 2
- Voice 🔴 Phase 3
- Sticker 🔴 Phase 3

## Ticket 🟡 Phase 2
- Create, Assign, Priority, Resolution, Close
- SLA (khusus modul Ticket) 🟡 Phase 2 — SLA dasar level respons pesan sudah dimulai lebih awal (lihat Conversation)

## Quick Reply 🟢 MVP
- Categories
- Shortcuts
- Variables 🔴 Phase 3

## Team Activity Overview — HRD 🟢 MVP ← *modul baru untuk menutup gap*
- Jumlah pesan masuk/keluar per hari (agregat dari Shared Inbox & Send Message)
- Response time rata-rata per CS (dari Response Time Tracking)
- Jumlah kontak & pesan terkirim per Marketing
- Status device aktif/nonaktif per Admin
- **Catatan HRD** 🟢 MVP ← *baru di v3.2* — HRD dapat menambahkan catatan internal singkat yang ditautkan ke tim atau individu (contoh: "response time CS-A tinggi minggu ini, perlu ditinjau"). Catatan bersifat internal untuk HRD sendiri, **tidak** memicu notifikasi otomatis ke pihak lain dan **tidak** menjadi bagian dari workflow approval formal.
- **Batasan sengaja:** tanpa scoring/KPI formal, tanpa approval workflow, tanpa notifikasi ke pihak lain — itu semua tetap 🔴 Phase 3 (KPI Center & Campaign Approval)

## Calendar 🔴 Phase 3
- Follow Up, Campaign Schedule, Reminder

## Analytics
- Device 🟡 Phase 2
- CS 🟡 Phase 2
- Response Time 🟡 Phase 2
- Campaign 🟢 MVP
- Team (KPI formal) 🔴 Phase 3
- Marketing 🔴 Phase 3
- Delivery Rate 🔴 Phase 3
- Reply Rate 🔴 Phase 3

## Reports
- CSV 🟡 Phase 2
- PDF 🔴 Phase 3
- Excel 🔴 Phase 3

## Notifications
- Device Logout 🟢 MVP
- Queue Failed 🟢 MVP
- QR Expired 🟢 MVP
- Ticket Assigned 🟡 Phase 2
- Follow-up Reminder 🔴 Phase 3
- Campaign Completed 🔴 Phase 3

## Audit 🔴 Phase 3
- Login, CRUD, Campaign, Settings, Device Activity

---

# 6. Permission Matrix

| Module | Admin | HRD | Marketing | CS | Fase |
|---|:---:|:---:|:---:|:---:|:---:|
| Users | CRUD | Read | - | - | 🟢 MVP |
| Devices | CRUD | Read | Read | Read | 🟢 MVP |
| Contacts | CRUD | Read | CRUD | Read | 🟢 MVP |
| Customers | CRUD | CRUD | Read | CRUD | 🟢 MVP |
| Inbox | Full | Read | Read | CRUD | 🟢 MVP |
| Send Message (manual) | - | - | Create | - | 🟢 MVP |
| Dashboard (per-role sederhana) | Full | Full | Own | Own | 🟢 MVP |
| Teams (pengelompokan user ke tim) | CRUD (user) | CRUD (grouping) | Read | Read | 🟢 MVP |
| Team Activity Overview | Read | Read | - | - | 🟢 MVP |
| Catatan HRD | - | Create/Read (own) | - | - | 🟢 MVP |
| Tickets | Full | Full | - | CRUD | 🟡 Phase 2 |
| Reports | Full | Full | Full | Read | 🟡 Phase 2 |
| Roles | CRUD | - | - | - | ✅ Diimplementasikan |
| Campaign | CRUD | — | CRUD | — | 🟢 MVP |
| Blast | CRUD | — | CRUD | — | 🟢 MVP |
| Analytics / KPI Center | Full | Full | Own | Own | 🔴 Phase 3 |
| Audit | Full | Read | - | - | 🔴 Phase 3 |
| Settings | CRUD | - | - | - | 🔴 Phase 3 |

---

# 7. Business Rules
- Device logout mengirim notifikasi ke Admin. 🟢 MVP
- Response time percakapan dicatat sejak pesan pertama masuk (dasar SLA & sumber data Team Activity Overview). 🟢 MVP
- HRD dapat melihat Team Activity Overview sejak MVP dan menambahkan Catatan HRD internal sebagai satu-satunya aksi aktif; belum ada scoring/approval formal. 🟢 MVP
- Pembuatan, penghapusan, dan reset password user adalah wewenang eksklusif Admin. HRD **tidak** dapat membuat/menghapus user — HRD hanya dapat mengelompokkan user yang sudah ada ke dalam Team melalui modul Team Management. 🟢 MVP
- Catatan HRD bersifat internal (hanya terlihat oleh HRD), tidak mengirim notifikasi otomatis ke user/tim yang dicatat, dan tidak memblokir/mengubah data apa pun di modul lain. 🟢 MVP
- Blast menggunakan queue dan rate limiting. 🔴 Phase 3
- Campaign harus disetujui HRD sebelum dijalankan. 🔴 Phase 3
- Ticket memiliki SLA formal dan escalation. 🟡 Phase 2
- Semua aktivitas tercatat pada audit log. 🔴 Phase 3

---

# 8. Non Functional Requirements
- Responsive 🟢 MVP
- REST API 🟢 MVP
- Redis 🟢 MVP
- Asynq 🟢 MVP
- Rate Limiting 🟡 Phase 2
- Docker ⏸️ Ditunda (dev lokal native via terminal)
- Dark Mode 🔴 Phase 3
- Horizontal Scaling 🔴 Phase 3
- Audit Trail 🔴 Phase 3
- OWASP Security 🔴 Phase 3
- Backup & Recovery 🔴 Phase 3

> **Catatan Redis & Asynq:** Masuk MVP karena dibutuhkan whatsmeow untuk session cache dan job reconnect device — bukan untuk Blast Engine (tetap 🔴 Phase 3).
>
> **Catatan Docker:** Backend dijalankan native via terminal (`go run` / binary `go build`) untuk development. MySQL & Redis jalan sebagai service native di OS lokal. Docker dipertimbangkan lagi khusus untuk deployment/production nanti.

---

# 9. Technology Stack
*(Berlaku di semua fase — tidak berubah per fase)*

**Frontend**
- Next.js 15, React 19, TypeScript, Tailwind CSS, Redux Toolkit, RTK Query

**Backend**
- Golang, Gin, GORM

**Infrastructure**
- MySQL (native lokal untuk development)
- Redis (native lokal untuk development)
- Asynq
- whatsmeow
- Docker *(ditunda — opsional untuk production/deployment nanti)*

---

# 10. Acceptance Criteria

**🟢 MVP — wajib per fitur:**
- Validation, Loading State, Error State, Permission Check

**🟡 Phase 2 — ditambahkan:**
- Empty State, Success State, Unit Test

**🔴 Phase 3 — ditambahkan:**
- Audit Log, Integration Test

---

# 11. Definition of Done

**🟢 MVP:**
- UI selesai
- API selesai
- Testing dasar lulus
- RBAC selesai (sudah diimplementasikan sejak awal)
- **Semua 4 role (Admin, CS, Marketing, HRD) memiliki minimal satu flow fungsional yang bisa dijalankan end-to-end tanpa bergantung pada fitur Phase 2/3** ← *kriteria baru, memastikan tidak ada role yang "kosong" saat rilis pertama*
- **HRD secara khusus memiliki minimal satu aksi aktif (Catatan HRD), bukan hanya observer pasif** ← *kriteria baru v3.2*

**🟡 Phase 2:**
- Dokumentasi diperbarui

**🔴 Phase 3:**
- Logging aktif
- Audit aktif
- Testing lulus penuh (unit + integration)