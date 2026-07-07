# Backendify Ecosystem Project Rules

Dokumen ini berisi pedoman arsitektur dan batasan lingkungan pengembangan lokal yang harus diikuti oleh agen AI.

## 1. Aturan Eksekusi Terminal
*   **DILARANG** menjalankan tool `run_command` secara mandiri untuk memulai server atau melakukan kompilasi. Pandu pengguna untuk memicunya secara manual via `launcher.js` atau perintah manual.

## 2. Standar Alokasi Port
*   **Port 8500 diblokir oleh Windows WinNAT**. Gunakan port berikut untuk layanan:
    *   Identity Provider Backend: `8600`
    *   API Gateway: `8601` (Dev Portal: `8601/portal/`)
    *   Admin Dashboard: `7500`
    *   Customer Portal: `7501`

## 3. Aturan Kode Go
*   Selalu gunakan `github.com/joho/godotenv` dan panggil `godotenv.Load()` di awal file `main.go` agar berkas `.env` terbaca.
*   Jika menambahkan pustaka impor baru, pastikan pustaka tersebut ditulis di dalam blok `require` pada file `go.mod` terlebih dahulu sebelum menyimpan berkas `.go` untuk menghindari auto-stripping dari IDE.

## 4. Aturan Next.js Frontend
*   Variabel env client-side wajib berawalan `NEXT_PUBLIC_` (contoh: `NEXT_PUBLIC_API_URL`).
*   **Pemisahan Akses Role**:
    *   Halaman atau fitur yang **khusus diakses oleh pengguna dengan role `admin`** wajib ditempatkan di dalam folder proyek `admin-dashboard` (port `7500`).
    *   Halaman atau fitur yang diakses oleh **publik** atau **role selain admin (seperti pengguna biasa/developer eksternal)** wajib ditempatkan di dalam folder proyek `customer-portal` (port `7501`).

## 5. Pedoman Transisi Tema & Performa UI (Next.js / Tailwind CSS)
*   **Instant Color Swapping (Perubahan Warna Instan):** Jangan gunakan animasi transisi warna (`transition-all`, `transition-colors`, `duration-300`, dll) pada kontainer tata letak utama (layout, sidebar, card, form, input) saat berpindah tema Light/Dark. Perubahan warna background, border, dan teks harus terjadi secara seketika (0ms) agar transisi tema di seluruh layar berjalan sinkron dan tanpa jeda visual (*UX delay*).
*   **Pembatasan Efek Backdrop Blur:** Hindari penggunaan filter `backdrop-blur-md` atau `backdrop-blur-xl` pada komponen statis, baris tabel, atau elemen yang diperbarui secara dinamis (seperti telemetry logs). Batasi penggunaan efek blur hanya untuk komponen melayang (*floating overlays*) seperti dropdown menu, popover, atau modal dialog.
*   **Spesifikasi Properti Transisi:** Hindari penggunaan kelas sapu jagat `transition-all` pada elemen interaktif. Gunakan kelas transisi properti yang ditargetkan secara spesifik seperti `transition-[transform,shadow]` untuk efek hover atau `transition-[width]` untuk animasi sidebar collapse/expand untuk memanfaatkan akselerasi GPU dan menghindari *layout reflow/repaint lag*.
