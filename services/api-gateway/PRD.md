Berikut adalah pembaruan dokumen **Product Requirement Document (PRD)** yang telah ditingkatkan untuk menyertakan komponen **API Management (Developer Portal & Subscription Quota Billing)** dengan tetap mempertahankan arsitektur *high-performance data plane* menggunakan bahasa Go.

---

# Product Requirement Document (PRD)

## Project Name: Go-Core Enterprise API Gateway & Management Platform (GoCEG)

| Document Info | Value |
| --- | --- |
| **Author** | Johanes Nicky |
| **Status** | Draft / Ready for Development |
| **Target Code Completion** | Juni 2026 |
| **Tech Stack Utama** | Go (Golang), Redis, PostgreSQL, Prometheus, OpenTelemetry, Consul |

---

## 1. Executive Summary & Objective

### 1.1 Latar Belakang

Dalam arsitektur *microservices* skala enterprise, komunikasi antar-klien dan puluhan *backend services* membutuhkan satu pintu masuk terpusat. Tanpa gateway, pengelolaan keamanan, pembatasan trafik (*rate limiting*), dan pemantauan sistem (*observability*) akan terfragmentasi dan menyulitkan maintenance. Di sisi lain, untuk membuka akses ke pihak luar (B2B/Third-Party Developers), dibutuhkan lapisan tata kelola (*API Management*) guna mengatur portal registrasi, dokumentasi, dan pembatasan kuota paket langganan.

### 1.2 Tujuan Proyek

Membangun platform kombinasi **API Gateway (Data Plane)** yang mandiri, berkinerja tinggi, dan *low-latency* menggunakan Go, serta **API Management (Control Plane)** untuk mengelola siklus hidup API, *developer onboarding*, kredensial eksternal, dan penegakan kuota langganan (*subscription billing enforcement*) berbasis Redis.

---

## 2. Scope of Work (Cakupan Proyek)

* **In Scope:**
* **Data Plane (Core Gateway Engine):**
* Pengembangan *core engine* routing berbasis HTTP/REST (Statis & Dinamis).
* Integrasi *Dynamic Service Discovery* via Consul.
* Sistem otentikasi ganda: Internal JWT Validation & External API Key Validation.
* *Distributed rate limiting* & *Distributed Quota Enforcement* berbasis Redis.
* Mekanisme pertahanan *Circuit Breaker* (Fault Tolerance).
* *Request/Response Transformation* & *Canary Traffic Splitting*.
* Sistem telemetri (Logging, Metrics, Tracing).


* **Control Plane (API Management Portal):**
* *Self-service Developer Portal* untuk pendaftaran pengguna eksternal dan manajemen API Key.
* Dokumentasi API terpusat menggunakan OpenAPI / Swagger UI.
* Sistem manajemen paket langganan (*Subscription Plan Definition*).
* *Background Sync Worker* untuk sinkronisasi data kuota dari Redis ke PostgreSQL.




* **Out of Scope:**
* Gateway Finansial (Payment Gateway Link untuk pembayaran otomatis menggunakan kartu kredit/invoice payment processor).
* Manajemen UI untuk monitoring grafik infrastruktur internal (visualisasi metrik diserahkan sepenuhnya ke Grafana).



---

## 3. Functional Requirements (Fitur & Spesifikasi)

### 3.1 Dynamic & Path-Based Routing Engine with Service Discovery

* **Deskripsi:** Gateway wajib mengidentifikasi *request* berdasarkan URL path dan meneruskannya ke layanan downstream yang sesuai secara dinamis.
* **Kriteria Penerimaan (Acceptance Criteria):**
* Request ke `GET /api/v1/users/*` diteruskan ke `User-Service`.
* Request ke `POST /api/v1/orders/*` diteruskan ke `Order-Service`.
* **Integrasi Service Discovery:** Mengambil alamat IP dan port *backend service* secara real-time dari Consul Registry.
* Jika rute tidak ditemukan atau service tidak terdaftar, kembalikan HTTP Status `404 Not Found`.



### 3.2 Dual-Layer Authentication & Context Injection

* **Deskripsi:** Memvalidasi hak akses baik dari pengguna internal (aplikasi sendiri) maupun mitra pihak ketiga (eksternal).
* **Kriteria Penerimaan (Acceptance Criteria):**
* **Internal Traffic:** Mengekstrak dan memvalidasi JWT dari header `Authorization: Bearer <JWT_TOKEN>`.
* **External Traffic (Baru):** Mengekstrak `X-API-Key` dari header. Validasi dilakukan *at the edge* dengan mencocokkan datanya pada cache Redis (`api_key:{key_string}`).
* Jika kredensial valid, injeksikan metadata konsumen (`X-Consumer-ID`, `X-Consumer-Tier`, `X-Consumer-Role`) ke header request sebelum diteruskan ke layanan downstream.



### 3.3 Distributed Rate Limiting (Token Bucket)

* **Deskripsi:** Melindungi sistem dari lonjakan trafik jangka pendek (DDoS ringan/abuse) per IP atau per Consumer ID.
* **Kriteria Penerimaan (Acceptance Criteria):**
* Konfigurasi default diatur berdasarkan tingkatan tier klien (misal: Free = 60 req/menit, Pro = 1000 req/menit).
* Jika batas terlampaui, potong request dan kembalikan HTTP Status `429 Too Many Requests`.



### 3.4 (Baru) Subscription Quota Enforcement & Sync Worker

* **Deskripsi:** Menghitung akumulasi volume penggunaan API berdasarkan paket langganan bulanan/harian klien dan melakukan sinkronisasi data persisten.
* **Kriteria Penerimaan (Acceptance Criteria):**
* **Real-time Counter:** Setiap request eksternal yang sukses akan memicu perintah atomik `INCRBY` pada struktur data Redis string `quota:{consumer_id}:{month_year}`.
* **Quota Breach Policy:** Jika nilai counter melebihi batas kuota paket langganan di Redis (misal: paket *Free* habis setelah 10.000 request), gateway menolak request berikutnya dengan HTTP Status `402 Payment Required` atau `429 Too Many Requests`.
* **Background Sync Worker:** Sebuah proses latar belakang (*cron-like job*) di dalam Go akan berjalan secara periodik untuk menyinkronkan total hit dari Redis kembali ke database PostgreSQL demi kebutuhan pelaporan (*historical audit*) dan tagihan (*billing*).



### 3.5 (Baru) Self-Service Developer Portal (Control Plane Web App)

* **Deskripsi:** Antarmuka web terpisah bagi *third-party developer* untuk mengonsumsi API enterprise secara teratur.
* **Kriteria Penerimaan (Acceptance Criteria):**
* **API Catalog:** Menampilkan daftar endpoint yang tersedia beserta spesifikasi interaktif menggunakan OpenAPI (Swagger UI).
* **API Key Management:** Developer dapat melakukan registrasi mandiri, membuat (*generate*), menyegarkan (*rotate*), atau menghapus (*revoke*) `X-API-Key` mereka. Setiap perubahan status key otomatis memperbarui database PostgreSQL dan cache Redis secara instan.
* **Usage Dashboard:** Menyediakan grafik konsumsi kuota API yang telah terpakai dari basis data PostgreSQL.



### 3.6 Circuit Breaker, Transformation, & Traffic Splitting

* **Deskripsi:** Menangani kestabilan downstream, transformasi data *at the edge*, dan implementasi rilis fitur bertahap.
* **Kriteria Penerimaan (Acceptance Criteria):**
* **Circuit Breaker:** Membuka sirkuit (status **Open**) jika *error rate* ke backend tujuan >50% dalam jendela waktu 10 detik, lalu kembalikan `503 Service Unavailable`.
* **Transformation:** Mengamankan response dengan menghapus header internal sensitif dan menyisipkan HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`).
* **Traffic Splitting:** Mampu membagi distribusi beban trafik untuk *Canary Deployment* (misal: 90% ke v1, 10% ke v2) berbasis algoritma *weighted round-robin*.



### 3.7 Access Control & Request Buffering

* **Deskripsi:** Filter perimeter terluar dari ancaman IP berreputasi buruk dan data raksasa.
* **Kriteria Penerimaan (Acceptance Criteria):**
* Blokir IP seketika jika terdaftar dalam *Allowlist/Blocklist* di Redis.
* Batasi ukuran request maksimum menggunakan `http.MaxBytesReader` (default maksimum 5MB untuk request non-upload). Kembalikan status `413 Payload Too Large` jika dilanggar.



---

## 4. Non-Functional Requirements (Kualitas Sistem)

### 4.1 Performance & Latency

* **Overhead Minim:** Seluruh proses evaluasi teknis data plane (routing, validasi API Key di Redis, pengecekan kuota langganan) tidak boleh menambah latensi internal lebih dari **< 5ms**.
* **Stateless Gateway:** Layer gateway harus sepenuhnya *stateless* (bergantung pada Redis untuk state cepat) sehingga instance gateway Go dapat di-*scale* secara horizontal dengan mudah memakai load balancer penyeimbang.

### 4.2 Observability & Telemetry

* Logging terstruktur JSON via `zap` atau `zerolog`.
* Koleksi metrik operasional terintegrasi dengan Prometheus (`http_requests_total`, `http_request_duration_seconds`).
* Pelacakan terdistribusi mengadopsi standar OpenTelemetry (OTel) dengan propagasi `X-Trace-ID` dari edge hingga mikroservis terdalam.

---

## 5. System Architecture Overview (High-Level)

```text
                               ┌───────────────────────────────┐
                               │     Control Plane Portal      │
                               │  (Developer Register & Admin) │
                               └───────────────┬───────────────┘
                                               │
                                               ▼
                                  ┌────────────────────────┐
                                  │   PostgreSQL DB Main   │
                                  │ (Users, Plans, History)│
                                  └────────────┬───────────┘
                                               │
                       ┌───────────────────────┴───────────────────────┐
                       │  (Sync Kredensial)       (Background Worker)  │
                       ▼                                               ▲
┌──────────────────────────────────────────────────────────────────────┴─┐
│                     Go Data Plane API Gateway Engine                   │
│                                                                        │
│  [Client Request] ──► 1. Security Guard (Max Payload & IP Blocklist)   │
│                       2. Telemetry Injected (Trace ID Placement)       │
│                       3. APIM Quota Enforcer (Check & Counter Redis)   │
│                       4. Dual-Auth Edge (Validate JWT or API-Key)      │
│                       5. Circuit Breaker & Traffic Splitting            │
│                       6. Reverse Proxy ──► [Consul Endpoint Lookup]    │
└────────────────────────────────────────────────────────────────────────┘
                                                         │
                                               ┌─────────┴─────────┐
                                               ▼                   ▼
                                        [Service v1]         [Service v2]

```

---

## 6. Milestones & Timeline Rencana Kerja

1. **Fase 1: Core Proxy & Base Security (Minggu 1)**
* Setup arsitektur folder standar Go (*Standard Go Project Layout*).
* Implementasi `httputil.ReverseProxy` statis dengan integrasi `http.MaxBytesReader`.


2. **Fase 2: Dual-Authentication & Traffic Control (Minggu 2)**
* Pembuatan middleware JWT Validation.
* Implementasi *API Key Auth Middleware* yang terintegrasi penuh dengan pembacaan cache Redis.
* Pengembangan *Distributed Rate Limiting* berbasis Redis token bucket.


3. **Fase 3: APIM Quota Enforcement & Transformation (Minggu 3)**
* Implementasi middleware *Quota Enforcer* (`INCRBY` Redis) untuk pembatasan paket langganan.
* Penulisan *Background Sync Worker* di Go untuk memindahkan agregasi hit kuota dari Redis ke database relational PostgreSQL.
* Pembuatan modul *Canary Deployment* dan manipulasi header keamanan.


4. **Fase 4: Control Plane Portal & Dynamic Discovery (Minggu 4)**
* Rancang bangun database schema PostgreSQL (tabel `consumers`, `api_keys`, `subscription_plans`).
* Integrasi Consul SDK ke dalam router gateway untuk konversi alamat rute dinamis.
* Penyusunan halaman etalase dokumentasi Swagger/OpenAPI di Developer Portal.


5. **Fase 5: Chaos Engineering, Load Testing & Hardening (Minggu 5+)**
* *Stress testing* terpusat menggunakan `wrk` atau `Vegeta` untuk menjamin seluruh evaluasi beruntun (Auth + Rate Limit + Quota Counter) mempertahankan performa overhead di bawah batas **< 5ms**.
* Simulasi pemutusan koneksi Redis/Consul untuk memvalidasi performa *fallback routing* dan ketahanan *Circuit Breaker*.