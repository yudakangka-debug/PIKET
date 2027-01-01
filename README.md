# SIPIKET — Sistem Informasi Buku Piket, Buku Tamu & Jadwal Piket

Aplikasi web terpadu **Pemerintah Kecamatan Cikancung, Kabupaten Bandung** (*Bandung BEDAS: Bangkit, Edukatif, Dinamis, Agamis, Sejahtera*) untuk pencatatan **Buku Piket (Informasi Kejadian)**, **Buku Tamu Instansi**, dan **Jadwal Piket Petugas** dengan **Login Face Recognition Akurat (3 Peran)** serta **Database Cloud Google Spreadsheet**.

- **Akses Aplikasi Online (GitHub Pages HTTPS):** https://yudakangka-debug.github.io/PIKET/
- **Panduan Menghubungkan Google Spreadsheet (5 Menit):** [PANDUAN_SETUP_SPREADSHEET.md](./PANDUAN_SETUP_SPREADSHEET.md)

## Fitur Utama

### 1. Login Face Recognition Akurat + 3 Peran (RBAC)
- Menggunakan **SSD MobileNetV1 + 68 Titik Landmark + ResNet-34 (128-Dimensi)** langsung melalui HTTPS GitHub Pages.
- **Anti-Foto (Liveness Detection):** Memverifikasi kedipan mata (*Eye Aspect Ratio*) / gerak wajah alami sebelum pencocokan.
- **Registrasi 3 Pose Wajah** (lurus, sedikit kiri, sedikit kanan) untuk akurasi tinggi dan stabil di berbagai pencahayaan.
- **Pencocokan Server-Side di Google Apps Script** (vektor biometrik pengguna lain tidak pernah dikirim ke browser yang belum login).
- **3 Hak Akses (Role-Based Access Control):**
  - **Admin:** Kelola akun pengguna, registrasi Face ID semua pegawai, kelola Buku Piket, Buku Tamu, Jadwal Piket, Audit Log, serta Pengaturan Spreadsheet & Kop Laporan.
  - **Penanggung Jawab (PJ):** Verifikasi & persetujuan catatan kejadian Buku Piket (plus catatan/arahan PJ), kelola Jadwal Piket, pantau Audit Log, serta Cetak/Ekspor Laporan.
  - **Petugas:** Input & perbarui catatan kejadian Buku Piket, input & Check-Out Buku Tamu, lihat Jadwal Piket pribadi/harian, serta cetak rekap laporan.

### 2. Buku Piket (Catatan Informasi Kejadian)
- Mencatat tanggal, jam, shift, kategori kejadian, tingkat prioritas (`Rendah`, `Sedang`, `Tinggi`, `Darurat`), lokasi/desa/ruangan, uraian kronologi, tindak lanjut, dan alur verifikasi Penanggung Jawab (`Dilaporkan` → `Dalam Penanganan` → `Selesai` → `Terverifikasi`).

### 3. Buku Tamu Instansi
- Pencatatan tamu masuk (nama, instansi/desa asal, kontak/identitas, jumlah orang, bidang tujuan, bertemu dengan, keperluan) dilengkapi tombol **Check-Out 1 Klik** untuk mencatat jam keluar otomatis.

### 4. Jadwal Piket Fleksibel (Siap Format Custom)
- Mendukung pengaturan tanggal, hari, shift, regu/kelompok, petugas, unit/bidang, dan penanggung jawab.
- Dilengkapi **Impor CSV Massal** & unduh template CSV.
- Struktur data menyertakan kolom `meta_json` dan konfigurasi shift dinamis sehingga mudah disesuaikan dengan format jadwal resmi instansi kapan saja.

### 5. Cetak & Ekspor Laporan Resmi (PDF & CSV)
- Rekap **Harian, Mingguan, Bulanan, dan Rentang Tanggal Custom** (per modul atau **Rekap Gabungan**).
- **Cetak / Simpan PDF Resmi** lengkap dengan Kop Surat **Pemerintah Kabupaten Bandung — Kecamatan Cikancung** dan blok tanda tangan (Camat, Penanggung Jawab, Petugas).
- **Download PDF Langsung** (landscape A4) dan **Ekspor CSV (UTF-8 BOM)** siap buka di Microsoft Excel.

## Arsitektur Sistem

```
PIKET/
├── index.html                      # Aplikasi SPA utama (PWA + HTTPS GitHub Pages)
├── css/style.css                   # Desain modern + stylesheet cetak PDF Kop Surat
├── js/
│   ├── config.js                   # Konfigurasi instansi, kategori, shift & data demo
│   ├── api.js                      # Bridge API Google Apps Script + Mode Demo Lokal
│   ├── face-auth.js                # Engine Face Recognition 128-D + Liveness Blink
│   ├── reports.js                  # Generator PDF Kop Surat, Direct jsPDF & CSV Excel
│   └── app.js                      # Controller utama SPA & RBAC 3 Peran
├── google-apps-script/
│   └── Code.gs                     # Backend API & auto-setup 6 tab Google Spreadsheet
├── manifest.json & sw.js           # Dukungan PWA (bisa di-install di HP & Desktop)
└── PANDUAN_SETUP_SPREADSHEET.md    # Panduan langkah demi langkah setup Spreadsheet
```

> **Catatan Keamanan:** Demi keamanan data instansi, kredensial admin produksi dan URL Web App Spreadsheet tidak disimpan keras (*hardcoded*) di repository publik ini. Pengelolaan akun, rotasi password (SHA-256 salted), dan pendaftaran Face ID dilakukan langsung melalui aplikasi setelah terhubung ke Google Spreadsheet resmi instansi.
