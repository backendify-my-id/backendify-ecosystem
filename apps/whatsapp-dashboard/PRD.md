# Product Requirement Document (PRD)

**Nama Proyek:** WhatsApp Contact & Message Manager Dashboard (WACM)

**Versi Next.js:** `^14.1.0` (App Router)

**Status:** Proposing

---

## 1. Ringkasan Eksekutif (Executive Summary)

Proyek ini bertujuan untuk membangun antarmuka web (*dashboard*) internal yang responsif dan mudah digunakan untuk mengelola perangkat WhatsApp, manajemen basis data kontak (termasuk impor data massal), serta memfasilitasi pengiriman berbagai jenis pesan (*broadcast*) ke daftar kontak atau grup secara efisien dengan memperhatikan aspek keamanan akun (anti-ban/jeda waktu).

## 2. Arsitektur Sistem Sederhana

Aplikasi ini akan dibagi menjadi dua komponen utama:

* **Frontend:** Next.js 14 (`^14.1.0`) dengan App Router, menggunakan Server Actions untuk komunikasi aman dan Tailwind CSS untuk antarmuka.
* **Backend Engine:** Menggunakan REST API & Websocket dari layanan `go-whatsapp-web-multidevice` (Golang) yang ada di folder services/go-whatsapp-web-multidevice.

---

## 3. Cakupan Fitur & Persyaratan Fungsional (Functional Requirements)

### Fitur 1: Manajemen Koneksi Perangkat (Device Connection)

* **Deskripsi:** Menghubungkan nomor WhatsApp ke sistem melalui halaman dasbor.
* **Kebutuhan Next.js:** * Halaman `/devices` menggunakan rendering dinamis untuk memantau status secara *real-time*.
* Integrasi Websocket di sisi klien untuk mendengarkan perubahan status koneksi (QR Code generated, Connected, Disconnected).


* **Alur Pengguna:**
1. Pengguna masuk ke menu Perangkat.
2. Klik "Tambah Perangkat Baru".
3. Sistem memanggil API backend (`/device/login` atau via pairing code) dan menampilkan QR Code di layar.
4. Pengguna memindai QR lewat ponsel mereka; status berubah menjadi *Connected*.



### Fitur 2: Manajemen Kontak & Segmentasi (Contact Database)

* **Deskripsi:** Mengelola data kontak tanpa perlu menyimpannya langsung di *handphone* fisik.
* **Kebutuhan Next.js:**
* Halaman `/contacts` untuk melihat daftar tabel kontak dengan fitur pencarian dan filter *Server-side*.
* Fitur **Impor File (CSV/XLSX):** Parsing file excel/csv di sisi klien atau via API Route Next.js untuk menyimpan ratusan kontak sekaligus ke database lokal (SQLite/Postgres).
* **Tagging/Labeling:** Pengguna dapat memberikan tag pada kontak (contoh: `Pelanggan`, `Prioritas`).



### Fitur 3: Pengirim Pesan Kaya Media (Rich Media Sender)

* **Deskripsi:** Menyediakan form pengiriman pesan satu arah atau massal dengan dukungan berbagai tipe berkas.
* **Kebutuhan Next.js:**
* Halaman `/send-message` berisi formulir interaktif.
* Komponen *File Upload* yang membatasi ukuran berkas sesuai batasan WhatsApp (misal: Gambar/Video maks 16MB, Dokumen maks 100MB).
* Pemilihan penerima bisa berupa **Nomor Tunggal**, **Berdasarkan Tag Kontak**, atau **Grup WhatsApp**.
* Endpoint API backend yang ditembak: `/send/text`, `/send/image`, `/send/file`, `/send/poll`.



### Fitur 4: Pengiriman Massal Aman & Penjadwalan (Bulk Sender & Safe Delay)

* **Deskripsi:** Memproses pengiriman pesan ke banyak kontak sekaligus dengan proteksi keamanan agar nomor tidak diblokir.
* **Kebutuhan Next.js:**
* **Sistem Antrean (Queue System):** UI yang menampilkan baris antrean pesan yang sedang berjalan.
* **Form Interval/Jeda:** Input angka (detik) untuk mengatur waktu jeda antar-pesan (misal: jeda acak 5-10 detik).
* **Personalisasi Teks:** Menggunakan ekspresi berbasis token di textarea, contoh: `Halo {{nama}}`. Next.js secara dinamis akan memetakan data kolom Excel/Kontak sebelum teks dikirim ke API backend.



---

## 4. Persyaratan Non-Fungsional (Non-Functional Requirements)

### Keamanan (Security)

* **Autentikasi:** Dasbor dilindungi oleh sistem login (dapat menggunakan `next-auth` atau Middleware Next.js bawaan).
* **API Protection:** Token autentikasi untuk mengakses backend Go-WhatsApp harus disimpan dengan aman di `.env.local` dan hanya dipanggil lewat sisi server Next.js (*Server Components / Server Actions*) agar kredensial tidak bocor ke browser publik.

### Performa & Skalabilitas (Performance)

* **Optimasi Next.js 14:** Memaksimalkan penggunaan *React Server Components (RSC)* untuk merender tabel kontak dan riwayat log guna meminimalkan ukuran bundel JavaScript di sisi klien.
* **Streaming UI:** Menggunakan berkas `loading.js` bawaan Next.js untuk memberikan transisi kerangka kerja (*skeleton load*) yang mulus saat sistem memuat data kontak yang besar.

---

## 5. Struktur Folder yang Direkomendasikan (Next.js 14 App Router)
lihat seperti folder admin-dashboard atau struktur-folder.md
---

## 6. Rencana Pengujian (Testing Plan)

1. **Pengujian Integrasi Koneksi:** Memastikan status *token session* tersimpan dengan benar di SQLite (bawaan backend Go) dan Next.js dapat membaca perubahan status koneksi tersebut tanpa *delay*.
2. **Pengujian Parsing Data:** Mencoba mengunggah berkas Excel berisi 500 kontak dengan format nomor acak (08xxx, +62xxx, 62xxx) dan memastikan sistem melakukan sanitasi nomor menjadi format JID WhatsApp (`628xxx@s.whatsapp.net`).
3. **Pengujian Efek Jeda (Delay):** Memverifikasi bahwa jeda waktu antrean berjalan tepat waktu dan tidak memicu penumpukan memori (*memory leak*) pada server Next.js selama proses antrean massal aktif.