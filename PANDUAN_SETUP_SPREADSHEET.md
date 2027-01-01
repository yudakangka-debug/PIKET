# Panduan Setup Database Google Spreadsheet — SIPIKET

Ikuti 5 langkah berikut (sekitar 5 menit) agar aplikasi online **SIPIKET** di GitHub Pages terhubung secara real-time ke **Google Spreadsheet** milik Anda.

---

## Langkah 1 — Buat Google Spreadsheet Baru
1. Buka [Google Sheets](https://sheets.google.com) menggunakan akun Google resmi Anda.
2. Buat spreadsheet baru dan beri nama, misalnya: **`DATABASE SIPIKET KECAMATAN CIKANCUNG`**.

## Langkah 2 — Pasang Script Backend (`Code.gs`)
1. Di menu atas Google Spreadsheet, klik **Ekstensi (Extensions)** → **Apps Script**.
2. Hapus seluruh kode bawaan (`function myFunction() {}`) di file `Code.gs`.
3. Buka file [`google-apps-script/Code.gs`](./google-apps-script/Code.gs) dari repository ini, salin seluruh isinya, lalu tempelkan ke editor Apps Script.
4. Klik ikon **Simpan** (atau tekan `Ctrl + S`).

## Langkah 3 — Buat 6 Tab Database Otomatis
1. Pada toolbar atas editor Apps Script, pilih fungsi **`setupSpreadsheet`** pada dropdown fungsi.
2. Klik tombol **Jalankan (Run)**.
3. Saat muncul permintaan izin Google (*Authorization required*):
   - Klik **Tinjau izin (Review permissions)** → pilih akun Google Anda.
   - Jika muncul layar *"Google belum memverifikasi aplikasi ini"*, klik **Lanjutan (Advanced)** → **Buka proyek (tidak aman)** → **Izinkan (Allow)**.
4. Kembali ke tab Google Spreadsheet Anda — 6 sheet berikut sudah otomatis dibuat lengkap dengan header:
   - `Buku_Piket` (Catatan informasi kejadian & verifikasi PJ)
   - `Buku_Tamu` (Data kunjungan tamu & jam masuk/keluar)
   - `Jadwal_Piket` (Jadwal regu/shift piket + kolom fleksibel `meta_json`)
   - `Pengguna` (Data akun, Role `Admin` / `Penanggung Jawab` / `Petugas`, dan vektor biometrik wajah 128-D)
   - `Pengaturan` (Identitas kop surat, ambang akurasi Face ID, daftar shift)
   - `Audit_Logs` (Rekam jejak login Face ID & seluruh aktivitas)

## Langkah 4 — Deploy sebagai Web App API
1. Di pojok kanan atas editor Apps Script, klik **Terapkan (Deploy)** → **Deployment baru (New deployment)**.
2. Klik ikon gerigi di samping *"Pilih jenis"* → pilih **Aplikasi web (Web app)**.
3. Atur konfigurasi sebagai berikut:
   - **Deskripsi:** `SIPIKET API v1`
   - **Jalankan sebagai (Execute as):** `Saya (Me)`
   - **Yang memiliki akses (Who has access):** `Siapa saja (Anyone)`
4. Klik **Terapkan (Deploy)** lalu **Salin URL aplikasi web** (berakhiran `/exec`).

> **Catatan:** Setiap kali Anda mengubah kode `Code.gs` di kemudian hari, lakukan **Terapkan → Kelola deployment → Edit (ikon pensil) → Versi baru → Terapkan** agar URL `/exec` tetap sama.

## Langkah 5 — Hubungkan di Aplikasi SIPIKET & Aktifkan Admin + Face ID
1. Buka aplikasi online Anda di: **https://yudakangka-debug.github.io/PIKET/**
2. Pada halaman Login, klik tombol **Sambungkan Spreadsheet**.
3. Tempelkan URL Web App (`/exec`) lalu klik **Hubungkan Sekarang**.
4. Karena database masih baru, aplikasi otomatis menampilkan layar **Aktivasi Admin Pertama**:
   - Isi Nama Lengkap, NIP, Username, dan Password kuat (min. 6 karakter), lalu klik **Aktifkan Akun Admin & Masuk**.
5. Setelah masuk ke Dashboard:
   - Klik tombol **Daftarkan Wajah** (atau **Face ID Saya** di kiri bawah).
   - Izinkan akses kamera browser, lalu ambil **3 pose wajah** (lurus, sedikit kiri, sedikit kanan) dan simpan.
   - Tambahkan akun **Penanggung Jawab** dan **Petugas** di menu **Pengguna & Face ID**, lalu daftarkan 3 pose wajah masing-masing pegawai.

Selesai! Kini Admin, Penanggung Jawab, dan Petugas dapat langsung login menggunakan **Face Recognition Akurat**, dan seluruh data tersimpan otomatis di Google Spreadsheet Anda.

---

## Tips Agar Face Recognition Paling Akurat
- Pastikan halaman dibuka lewat **HTTPS** (GitHub Pages sudah otomatis HTTPS) agar browser mengizinkan kamera.
- Saat registrasi 3 pose, pastikan cahaya merata di wajah (tidak membelakangi jendela terang).
- Di menu **Pengaturan & Sheet**, Admin dapat memilih tingkat ketegasan ambang akurasi:
  - `0.40` (Sangat Ketat — keamanan maksimal)
  - `0.45` (Akurat Seimbang — direkomendasikan)
  - `0.50` (Lebih toleran untuk ruangan cahaya redup)

## (Opsional) Menyimpan URL Spreadsheet Default untuk Semua Perangkat
Agar setiap perangkat petugas yang membuka `https://yudakangka-debug.github.io/PIKET/` langsung terhubung ke Spreadsheet Anda tanpa perlu menempelkan URL satu per satu:
1. Buka file `js/config.js` di GitHub repository `PIKET`.
2. Isi konstanta `DEFAULT_GAS_URL = 'https://script.google.com/macros/s/.../exec';` dengan URL Web App Anda.
3. Simpan / commit perubahan — GitHub Pages akan otomatis memperbarui situs dalam 1–2 menit.
