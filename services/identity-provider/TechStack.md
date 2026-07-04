# Dokumen Arsitektur & Standar Tech Stack
### Sistem Komponen Skala Enterprise: Go Fiber & Next.js App Router

| Metadata Dokumen | Detail Konten |
| :--- | :--- |
| **Nomor Dokumen** | ARCH-2026-004 |
| **Klasifikasi** | Internal Rahasia (Confidential) |
| **Disusun Oleh** | Enterprise Solution Architect |
| **Tanggal Efektif** | 17 Juni 2026 |
| **Versi** | v1.0.0-Enterprise |
| **Target Ekosistem** | Microservices / Modular Monolith |

---

## 1. Eksekutif Ringkasan & Prinsip Arsitektur

Dokumen ini menetapkan standar teknis, struktur proyek, serta pola integrasi untuk pengembangan sistem skala enterprise menggunakan kombinasi komponen backend **Go Fiber** dan frontend **Next.js (App Router)**. Tujuan utama dari standarisasi ini adalah menjamin aspek keandalan (*reliability*), skalabilitas horizontal (*horizontal scalability*), keamanan ketat (*enterprise security*), serta isolasi kode yang memungkinkan kolaborasi multi-tim tanpa hambatan integrasi (*maintainability*).

> ### 💡 4 Pilar Utama Arsitektur Enterprise:
> * **Strict Decoupling:** Pemisahan mutlak antara logika bisnis, transport layer (HTTP/Framework), dan mekanisme persistensi data.
> * **Fail-Fast & Resilient:** Implementasi penanganan error yang eksplisit, sirkuit pemutus, serta batasan waktu (*timeout/deadline*) yang ketat.
> * **Type-Safe Contracts:** Integrasi end-to-end yang divalidasi dengan TypeScript di sisi frontend dan kontrak API formal (OpenAPI/Swagger).
> * **Zero-Trust Configuration:** Manajemen rahasia/kredensial tersentralisasi tanpa *hardcoded value*, dilengkapi pembatasan akses berbasis peran mendalam.

---

## 2. Matriks Teknologi & Manajemen Ketergantungan

Seluruh tim pengembangan wajib mematuhi batasan versi library dan komponen dasar berikut untuk menjaga konsistensi di lingkungan *Staging* maupun *Production*:

| Komponen | Teknologi Terpilih | Versi Minimum | Justifikasi & Fungsi Enterprise |
| :--- | :--- | :--- | :--- |
| **Backend Core** | Go (Golang) | v1.22+ | Performa tinggi, manajemen memori efisien, native concurrency (Goroutines), dan penambahan fitur *Structured Logging (slog)*. |
| **Web Framework** | Go Fiber | v3.0.0-beta+ | Engine berbasis *fasthttp* dengan alokasi memori mendekati nol, routing tercepat di kelasnya, ekosistem middleware enterprise lengkap. |
| **Database ORM** | GORM / sqlx (Hybrid) | v1.25+ | Mendukung Connection Pooling otomasi, replikasi Read/Write Split, proteksi SQL Injection bawaan, serta database migrasi terlacak. |
| **Frontend Core** | Next.js (App Router) | v15.0+ | Mendukung React Server Components (RSC) untuk optimasi performa, Streaming HTML, Server Actions, serta optimasi SEO bawaan. |
| **Language Standard** | TypeScript | v5.0+ | Menjamin *compile-time type safety*, dokumentasi mandiri via antarmuka (*interface*), mencegah *runtime error* krusial. |
| **State Caching** | TanStack Query v5 | v5.0+ | Manajemen sinkronisasi data server ke client secara asinkron, deklaratif cache, auto-retry, dan penanganan kondisi jaringan *offline*. |
| **Infrastructure** | Redis Cluster & PostgreSQL | v7.2+ / v16+ | Persistensi data transaksional dengan skalabilitas ACID tingkat tinggi, dikombinasikan dengan Redis untuk distributed session & OTP caching. |

---

## 3. Standar Struktur Proyek Backend (Clean / Hexagonal Architecture)

Mengadopsi standar *Golang Standard Project Layout*, seluruh kode diletakkan di dalam direktori internal untuk mengisolasi akses enkapsulasi. Pengorganisasian folder tidak lagi berdasarkan tipe komponen, melainkan berbasis **Modul Fitur/Domain (Domain-Driven Design)**.

```text
backend/
├── api/
│   └── openapi.yaml           ← Kontrak API formal (Swagger / OpenAPI Specification)
├── cmd/
│   └── api/
│       └── main.go            ← Titik masuk aplikasi (Inisialisasi DI Container, Server Bootstrap)
├── deployment/
│   ├── Dockerfile.prod        ← Multi-stage Docker build untuk efisiensi image size (< 30MB)
│   └── docker-compose.yml     ← Standarisasi konfigurasi environment lokal / testing
├── internal/                  ← Terproteksi oleh Go compiler, tidak dapat di-import modul eksternal
│   ├── auth/                  ← Kapsul Fitur Domain Otentikasi
│   │   ├── delivery/
│   │   │   └── http_handler.go← Hanya mengurusi konteks Fiber (request parsing, response mapping)
│   │   ├── repository/
│   │   │   └── pg_repo.go     ← Implementasi query spesifik PostgreSQL/GORM
│   │   ├── service/
│   │   │   └── auth_service.go← Inti logika bisnis (Murni bebas dari dependency framework HTTP)
│   │   ├── entity.go          ← Definisi data domain model, database schema, & DTO
│   │   └── auth.go            ← Interface / Kontrak abstraksi untuk Service & Repository
│   ├── middleware/
│   │   ├── auth_jwt.go        ← Validasi token, ekstraksi klaim, penegakan RBAC
│   │   └── rate_limiter.go    ← Mencegah brute-force menggunakan algoritma Token Bucket berbasis Redis
│   ├── config/
│   │   ├── database.go        ← Setup gorm.DB dengan pooling (MaxOpenConns, MaxIdleConns, ConnMaxLifetime)
│   │   ├── redis.go           ← Inisialisasi failover go-redis client cluster
│   │   └── config.go          ← Object-mapping env menggunakan library Viper / Cleanenv
│   └── platform/              ← Abstraksi infra pendukung (Structured Logger Uber-Zap, Mailer, Cryptography)
├── pkg/                       ← Kode publik utility yang aman digunakan oleh sistem eksternal lain
├── Makefile                   ← Automasi perintah (make migrate-up, make test-coverage, make run)
├── go.mod
└── go.sum

```

---

## 4. Standar Struktur Proyek Frontend (Feature-Based Modular React)

Untuk mencegah pembengkakan folder komponen global, Next.js disusun menggunakan pendekatan modular. Setiap modul besar memiliki ekosistem mandiri (isolasi mandiri) yang diekspos melalui satu gerbang *entry point* publik.

```text
frontend/
├── public/                    ← Aset statis teroptimasi (SVG, Favicon, Images)
├── src/
│   ├── app/                   ← Routing Layer Khusus (Next.js App Router - Berbasis File)
│   │   ├── layout.tsx         ← Root layout utama: Injeksi Global Providers (QueryClient, Theme)
│   │   ├── page.tsx           ← Entrypoint halaman utama sistem (Landing/Root)
│   │   ├── globals.css        ← Direktif Tailwind CSS tingkat dasar & desain sistem token
│   │   └── (auth)/            ← Route Group (Mengisolasi layout tanpa memengaruhi segmen path URL)
│   │       ├── login/
│   │       │   └── page.tsx   ← Menangani render instruksi komponen <LoginForm/> di level server
│   │       ├── register/
│   │       │   └── page.tsx   ← Endpoint UI Pendaftaran (/register)
│   │       └── layout.tsx     ← Layout spesifik otentikasi (Desain split-screen banner)
│   ├── components/            ← Global Reusable Design System (Atomic Architecture)
│   │   ├── ui/                ← Komponen dasar terkecil (Button, Input, Badge, Dialog, Dropdown)
│   │   │   └── alert-modal.tsx
│   │   └── layout/            ← Komponen struktural global (Navbar, Sidebar, Footer Enterprise)
│   ├── features/              ← Batasan Fitur Bisnis Terisolasi
│   │   ├── auth/              ← Enkapsulasi Fitur Otentikasi
│   │   │   ├── components/    ← Komponen internal fitur (LoginForm, RegisterCard, OtpForm)
│   │   │   ├── hooks/         ← Custom React hooks (useAuthMutation, useMfaSession)
│   │   │   ├── services/      ← Implementasi API endpoint call khusus auth
│   │   │   ├── types/         ← Interface TypeScript untuk payload request dan response API
│   │   │   └── index.ts       ← Public API / Exposer tunggal komponen fitur ke luar
│   │   └── user-management/
│   ├── lib/                   ← Konfigurasi SDK Pihak Ketiga & Klien Core
│   │   ├── axios-client.ts    ← Abstraksi Axios dengan interceptor auto-refresh token & tracking id
│   │   └── utils.ts           ← Penggabungan utilitas styling tingkat tinggi (tailwind-merge & clsx)
│   ├── stores/                ← Global Client State Management (Zustand Light Store)
│   └── types/                 ← Tipe data global cross-feature
├── .env.development
├── .env.production            ← Proteksi ketat: Variabel tanpa prefix NEXT_PUBLIC_ tidak akan bocor ke client
├── next.config.mjs            ← Security Headers (CSP, X-Frame-Options, HSTS, CORS configuration)
├── tsconfig.json              ← Strict mode diaktifkan secara wajib (noImplicitAny: true)
└── tailwind.config.ts

```

---

## 5. Protokol Keamanan & Aliran Integrasi Data (Contract Integration)

### 5.1 Standar Keamanan Otentikasi

Sistem wajib menerapkan mekanisme otentikasi berbasis token ganda gembok terpisah (**Double-Token Lock System**):

* **Access Token (JWT):** Masa aktif pendek (15 Menit), disimpan secara eksklusif dalam memori runtime aplikasi frontend (bukan di localStorage). Memuat klaim enkripsi ID pengguna dan struktur hak akses (*Role-Based Access Control*).
* **Refresh Token:** Masa aktif panjang (7 Hari), disimpan menggunakan cookie HTTP-Only, Secure, SameSite=Strict, dan terenkripsi. Token ini dicatat di dalam Redis Cluster untuk kapabilitas pembatalan instan (*instant revocation*) jika terdeteksi anomali.

### 5.2 Skema Integrasi Validasi Data (End-to-End)

Untuk menjaga sinkronisasi data yang ketat antara backend Go dan frontend Next.js, seluruh pertukaran pesan harus divalidasi di kedua ujung terminal menggunakan aturan skema terpadu berikut:

| Alur Proses | Sisi Frontend (Next.js) | Sisi Backend (Go Fiber) |
| --- | --- | --- |
| **Validasi Input** | Menggunakan kombinasi **React Hook Form** dan schema validator **Zod** untuk deteksi kesalahan pengetikan sebelum paket dikirim ke jaringan. | Menggunakan ekosistem **go-playground/validator** yang dieksekusi secara otomatis di level middleware kustom Fiber sebelum menyentuh fungsi inti *service*. |
| **Struktur Kontrak JSON** | TypeScript Interfaces hasil dari auto-generate OpenAPI spec untuk menjamin akurasi tipe data. | Struktur objek Go (*struct*) yang dilengkapi tag dekorator pencetakan eksplisit seperti `json:"email" validate:"required,email"`. |
| **Format Respon Seragam** | Fungsi interceptor Axios menangani pemetaan terpadu tipe data error berstandar industri. | Helper response global wajib menghasilkan struktur seragam:<br>

<br>`{ "success": boolean, "data": T, "errors": [...], "meta": {} }` |

---

## 6. Strategi Pengujian (Testing Strategy)

Proyek enterprise mewajibkan implementasi otomatis pengujian dengan ambang batas cakupan kode (*code coverage threshold*) minimal **80%** sebelum otomatisasi CI/CD mengizinkan proses *deployment* ke *main branch*:

1. **Unit Testing (Backend):** Logika bisnis pada file `internal/*/service/*_service.go` wajib diuji secara terisolasi. Ketergantungan terhadap database wajib disimulasikan menggunakan objek tiruan (*Mocking*) berbasis library **uber/mock** atau **stretchr/testify**.
2. **Integration Testing (Backend):** Pengujian validasi handler HTTP dengan memanipulasi *request* dan *response* menggunakan paket bawaan `net/http/httptest` untuk memastikan middleware, routing, dan database pooling berjalan serasi.
3. **End-to-End (E2E) Testing (Frontend):** Simulasi aksi nyata pengguna (seperti alur Login, pengisian formulir OTP, hingga kegagalan sistem) menggunakan framework **Playwright** di lingkungan container terisolasi.

```