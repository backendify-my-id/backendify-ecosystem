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
*   **Pembatasan Efek Backdrop Blur:** Hindari penggunaan filter `backdrop-blur-md` or `backdrop-blur-xl` pada komponen statis, baris tabel, atau elemen yang diperbarui secara dinamis (seperti telemetry logs). Batasi penggunaan efek blur hanya untuk komponen melayang (*floating overlays*) seperti dropdown menu, popover, atau modal dialog.
*   **Spesifikasi Properti Transisi:** Hindari penggunaan kelas sapu jagat `transition-all` pada elemen interaktif. Gunakan kelas transisi properti yang ditargetkan secara spesifik seperti `transition-[transform,shadow]` untuk efek hover atau `transition-[width]` untuk animasi sidebar collapse/expand untuk memanfaatkan akselerasi GPU dan menghindari *layout reflow/repaint lag*.
*   **Dilarang Keras pada Baris/Item Kontainer Dinamis:** Jangan menyisipkan kelas transisi warna atau `transition-all` pada item daftar (list items/rows), kartu grid, tabel dinamis, atau kontainer data dalam loop `map()` agar perubahan status visual dan tema terjadi secara instan tanpa delay render berulang.
*   **Dilarang Menggunakan Warna Latar Belakang Gelap Kaku (Hardcoded Dark Backgrounds):** Dilarang keras meng-hardcode warna latar belakang gelap permanen (seperti `bg-[#0e0f12]` atau `bg-zinc-950` secara mutlak) pada elemen masukan (*inputs*, *select dropdowns*, *textareas*, *buttons*) atau kontainer tanpa dukungan variasi responsif Light/Dark mode. Selalu gunakan warna latar belakang kontekstual proyek seperti `bg-background`, `bg-card`, atau selector `dark:` yang adaptif agar elemen secara dinamis menyesuaikan diri terhadap perubahan tema secara instan.

## 6. Aturan Keamanan & Dialog Konfirmasi UI
*   **Wajib Menggunakan Modal Kustom untuk Tindakan Kritis:** Dilarang keras menggunakan kotak konfirmasi bawaan browser (`confirm(...)`) atau melakukan penghapusan instan tanpa persetujuan untuk menyetujui tindakan destruktif/penting (seperti menghapus rute gateway, menghapus akun konsumen/developer, mencabut/merotasi API Key, menghapus OIDC Client, menghapus akun pengguna, mengakhiri sesi aktif, serta menghapus log riwayat media). Wajib menggunakan komponen kustom `<Dialog>` dari `@monorepo/ui` demi menjaga konsistensi visual ekosistem.
*   **Pembatasan Header CSP (Content-Security-Policy):** Header CSP hanya boleh disuntikkan secara dinamis pada respons dokumen HTML (`text/html`) di API Gateway. Dilarang menyuntikkan CSP pada aset biner/media statis mentah (seperti file MinIO S3) karena akan memblokir *inline style* penampil media bawaan browser (*browser built-in image viewer*).

