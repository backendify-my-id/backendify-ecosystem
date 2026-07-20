# Implementation Plan: WhatsApp Contact & Message Manager (WACM)

Rencana implementasi untuk membangun antarmuka dasbor **WhatsApp Contact & Message Manager** berbasis Next.js 14 (App Router) yang terintegrasi dengan backend engine Go-WhatsApp (`go-whatsapp-web-multidevice`).

---

## 1. Spesifikasi Teknis, Alokasi Port & Database

Mengikuti aturan pengembangan ekosistem di [.agent/AGENTS.md](file:///c:/Users/apany/Documents/GitHub/backendify-ecosystem/.agent/AGENTS.md):
*   **WACM Frontend (Next.js):** Dijalankan pada Port **`7502`** (melanjutkan alokasi admin `7500` & customer `7501`).
*   **Go-WhatsApp Backend Engine:** Dijalankan pada Port **`8610`** (bebas dari blokir WinNAT Windows).
*   **Database Engine:** Menggunakan **PostgreSQL** yang berjalan pada port `5433` (Dipisah menjadi database terpisah untuk frontend dan backend).

### Kredensial Database (PostgreSQL):
*   **Host:** `127.0.0.1`
*   **Port:** `5433`
*   **User:** `backendify`
*   **Password:** `supersecretpassword`
*   **WACM Frontend Database Name:** `backendify_wa_frontend` (untuk kontak, tag, antrean)
*   **Go-WhatsApp Backend Database Name:** `backendify_wa_backend` (untuk session WhatsApp)
*   **Schema:** `public`

### Environment Variables (`apps/whatsapp-dashboard/.env`):
```env
NEXT_PUBLIC_APP_URL=http://localhost:7502
NEXT_PUBLIC_API_URL=http://localhost:8610
DATABASE_URL="postgresql://backendify:supersecretpassword@127.0.0.1:5433/backendify_wa_frontend?schema=public"
```

---

## 2. Struktur Folder Proyek
Struktur folder mengikuti pola Next.js 14 App Router monorepo:

```
apps/whatsapp-dashboard/
├── prisma/
│   └── schema.prisma         # Definisi schema Prisma PostgreSQL (Contact, Tag, Queue)
├── src/
│   ├── app/
│   │   ├── layout.tsx        # Entry point layout global dengan ThemeProvider
│   │   ├── page.tsx          # Halaman dashboard overview (Total kontak, status antrean)
│   │   ├── devices/          # Manajemen status koneksi & scan QR Code
│   │   │   └── page.tsx
│   │   ├── contacts/         # Tabel data kontak, edit tag, dan import CSV/Excel
│   │   │   └── page.tsx
│   │   └── broadcast/        # Log pengiriman massal dan kontrol antrean (Queue)
│   │       └── page.tsx
│   ├── components/           # Komponen UI spesifik (ExcelImporter, QueueMonitor, QRScanner)
│   ├── hooks/                # Custom hooks (misal: useWhatsAppWs untuk live-status)
│   ├── lib/
│   │   ├── prisma.ts         # Singleton client Prisma
│   │   └── whatsapp-api.ts   # Helper REST client ke backend Go-WhatsApp
│   └── actions/              # Server Actions untuk operasi kontak, tag, & queue
├── package.json
└── tailwind.config.js
```

---

## 3. Skema Database (Prisma PostgreSQL)

Definisi database di `prisma/schema.prisma` untuk menyimpan kontak, label/tag, serta mengelola antrean broadcast secara andal menggunakan PostgreSQL:

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

model Contact {
  id        String       @id @default(uuid())
  phone     String       @unique // Format JID disanitasi: 628xxxxxxx@s.whatsapp.net
  name      String
  createdAt DateTime     @default(now())
  tags      ContactTag[]
}

model Tag {
  id        String       @id @default(uuid())
  name      String       @unique // Contoh: "Pelanggan", "Prioritas"
  contacts  ContactTag[]
}

model ContactTag {
  contactId String
  tagId     String
  contact   Contact @relation(fields: [contactId], references: [id], onDelete: Cascade)
  tag       Tag     @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@id([contactId, tagId])
}

model BroadcastQueue {
  id             String    @id @default(uuid())
  deviceId       String    // ID Device pengirim (sesuai Go-WhatsApp)
  recipientPhone String    // Format disanitasi: 628xxxxxxx@s.whatsapp.net
  messageText    String    // Mendukung placeholder {{nama}}
  mediaUrl       String?
  mediaType      String?   // "image" | "file" | "video" | "audio"
  status         String    @default("PENDING") // PENDING, SENDING, SENT, FAILED
  errorMessage   String?
  scheduledAt    DateTime  @default(now())
  sentAt         DateTime?
  createdAt      DateTime  @default(now())
}
```

---

## 4. Alur Kerja Fitur Utama (Flow & Architecture)

### 📊 Fitur 1: Manajemen Perangkat & Live QR Code (`/devices`)
*   **REST API:**
    *   `POST /devices` untuk mendaftarkan session baru (contoh device ID: `main-sender`).
    *   `GET /devices/:device_id/login` untuk meminta state login dan string QR base64.
*   **Live Status Sync:**
    *   Di sisi Next.js, buat hook WebSocket `useWhatsAppWs` yang terhubung ke `ws://localhost:8610/ws?key=main-sender` untuk menerima event update status secara real-time (`connected`, `qr`, `disconnected`).
    *   Jika status `qr`, render string base64 menjadi gambar QR Code interaktif.

### 👥 Fitur 2: Sanitasi Nomor & Impor Excel/CSV Massal (`/contacts`)
*   **Impor Data:**
    *   Gunakan library pure-JS seperti `xlsx` atau `papaparse` di sisi client.
    *   Parsing baris file Excel/CSV untuk memetakan nama, nomor ponsel, dan opsional kolom `Tag`.
*   **Sanitasi Nomor (JID Formatting):**
    *   Sistem secara otomatis mengubah string nomor ponsel pengguna:
        *   Menghapus karakter non-numerik (spasi, `-`, `+`).
        *   Mengubah awalan `08xxx` atau `+628xxx` menjadi format internasional `628xxx`.
        *   Menambahkan akhiran `@s.whatsapp.net` untuk menghasilkan format JID WhatsApp yang valid.
    *   Simpan data bersih ke database PostgreSQL via Server Action `bulkCreateContacts`.

### ✉️ Fitur 3: Pengirim Pesan & Variabel Dinamis (`/send-message`)
*   **Dukungan File:**
    *   Form pengiriman membatasi ukuran unggahan file (Gambar/Video maks 16MB, Dokumen maks 100MB).
*   **Format Pesan:**
    *   Mendukung pengiriman langsung ke **Nomor Tunggal**, **Segmen Tag**, atau **Grup JID** (diambil via `GET /groups`).
*   **Pemetaan Variabel Dinamis:**
    *   Jika pesan mengandung token `{{nama}}`, sistem Next.js akan membaca nama kontak dari database terlebih dahulu dan melakukan substitusi teks sebelum menembak REST API Go-WhatsApp `/send/message`.

### 🛡️ Fitur 4: Bulk Sender Aman dengan Jeda Waktu (Queue Worker)
*   **Sistem Antrean (Queue):**
    *   Ketika broadcast dipicu, baris antrean dibuat di tabel `BroadcastQueue` dengan status `PENDING`.
*   **Antrean Aman (Safe Delay Engine):**
    *   Untuk mencegah pemblokiran nomor (anti-ban), buat background queue processor sederhana berbasis NodeJS interval di Next.js:
        1. Ambil pesan teratas dengan status `PENDING`.
        2. Ubah status menjadi `SENDING`.
        3. Kirim pesan ke API backend Go-WhatsApp sesuai tipe (`/send-message`, `/send-image`, dll).
        4. Jika sukses, ubah status ke `SENT` dan catat `sentAt`. Jika gagal, ubah ke `FAILED` dengan `errorMessage`.
        5. Terapkan jeda waktu acak (misal: jeda dinamis antara 5 hingga 10 detik sesuai input pengguna) sebelum memproses pesan berikutnya.

---

## 5. Standar Desain UI & Animasi (Sesuai AGENTS.md)

*   **Pemberlakuan Instant Color Swapping:**
    *   Tema Light/Dark menggunakan Tailwind CSS. Seluruh kelas warna transisi (`transition-all`, `transition-colors`, dll.) **TIDAK BOLEH** dipasang di kontainer utama atau komponen tabel data/card. Warna harus langsung berganti secara instan (0ms) untuk menghindari lag visual.
*   **Bebas Efek Backdrop Blur Berat:**
    *   Halaman tabel kontak `/contacts` dan log broadcast `/broadcast` harus bersih dari `backdrop-blur` demi performa rendering 60 FPS saat pembaruan real-time berlangsung.
*   **Transisi Khusus:**
    *   Hanya terapkan `transition-[transform,shadow] duration-200` pada tombol-tombol tindakan, dan `transition-[width] duration-300` untuk collapsible sidebar.

---

## 6. Tahapan Eksekusi (Roadmap)

### Fase 1: Inisialisasi Proyek & Prisma (Hari 1)
*   Membuat aplikasi Next.js 14 di folder `apps/whatsapp-dashboard`.
*   Menghubungkan dependensi workspace lokal `@monorepo/ui` dan dependensi parser Excel (`xlsx`).
*   Mengatur koneksi string PostgreSQL di `.env.local` dan inisialisasi schema Prisma. Lakukan migrasi database (`npx prisma migrate dev`).

### Fase 2: Integrasi Perangkat & WebSocket (Hari 2)
*   Menghubungkan backend Go-WhatsApp (`go-whatsapp-web-multidevice`) ke database PostgreSQL. Dapat dijalankan secara lokal (port `5433`) atau via Docker container (`docker-compose up go-whatsapp`) yang langsung tersambung ke kontainer `postgres:5432` di jaringan Docker.
*   Membuat modul `/devices` di frontend lengkap dengan pembacaan status live via WebSocket dan render QR code.

### Fase 3: Database Kontak & Impor Data (Hari 3)
*   Membangun modul `/contacts` dengan tabel data pengguna berbasis PostgreSQL.
*   Membuat file uploader untuk membaca CSV/Excel dan meluncurkan modul sanitasi nomor otomatis.

### Fase 4: Pengiriman Broadcast & Engine Antrean Jeda (Hari 4)
*   Membangun modul `/send-message`.
*   Membuat scheduler queue worker sederhana berbasis Next.js untuk memproses antrean pesan massal dengan jeda aman dinamis.

### Fase 5: Evaluasi & Premium Styling Polish (Hari 5)
*   Pemeriksaan keselarasan visual tema Light/Dark.
*   Pengujian performa render list antrean di bawah beban 500+ pesan terkirim.
