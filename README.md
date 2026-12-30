# SakuKu — Pencatatan Keuangan Pribadi

SakuKu adalah aplikasi pencatatan keuangan pribadi berbasis web yang dapat dipasang sebagai Progressive Web App (PWA). Data transaksi dan preferensi disimpan lokal di browser sehingga dapat digunakan tanpa akun dan tetap tersedia offline setelah aplikasi dimuat.

## Teknologi

- HTML5 untuk struktur halaman dan dialog.
- CSS3 untuk responsivitas, animasi, safe-area perangkat, serta penyempurnaan komponen.
- Tailwind CSS melalui CDN untuk utilitas tata letak dan gaya.
- JavaScript murni untuk pencatatan, filter, analitik, penyimpanan, ekspor/impor, tema, dan instalasi PWA.
- Web Storage (`localStorage`) untuk transaksi, kategori, dan preferensi.
- Web App Manifest dan Service Worker API untuk instalasi serta cache app shell offline.
- Plus Jakarta Sans dari Google Fonts, dengan font sistem sebagai fallback.
- Grafik SVG yang dirender aplikasi untuk distribusi kategori dan tren.

## Fitur

- Ringkasan saldo, pemasukan, dan pengeluaran dengan filter periode dan opsi sembunyikan saldo.
- Tambah, edit, dan hapus transaksi; kategori transaksi dapat ditambah sendiri.
- Riwayat dengan pencarian dan filter jenis, kategori, serta bulan.
- Analitik pengeluaran berdasarkan kategori dan tren waktu.
- Tema terang dan gelap yang tersimpan di perangkat.
- Ekspor transaksi ke CSV, backup dan pemulihan JSON, serta data contoh untuk demo.
- Status jaringan, instalasi PWA, dan penggunaan offline melalui Service Worker.
- Sinkronisasi transaksi ke Supabase (`transactions`) dengan `localStorage` sebagai fallback offline.
- Smart Input AI untuk mengubah kalimat transaksi menjadi catatan terstruktur menggunakan Gemini API.
- Tanya AI untuk konsultasi keuangan dengan persona dan memori pengguna yang dapat diatur, serta konteks saldo, arus kas bulan berjalan, kategori pengeluaran, dan 10 transaksi terbaru.
- Riwayat percakapan Tanya AI tersimpan lokal, dengan opsi Hapus Chat untuk memulai percakapan baru.
- Layout responsif mobile-first untuk ponsel, tablet, dan desktop, dengan header full-width serta konten utama berlebar maksimal 5xl pada desktop.

## Skema warna

### Terang

- Latar utama: `#F5EFE6`; navbar atas dan tab bar: `#7895B2`.
- Beranda: hero saldo memakai gradasi `#435F7B` ke `#AEBDCA`, kartu grafik `#AEBDCA`, dan transaksi terbaru `#7895B2`.
- Riwayat: kartu filter `#AEBDCA`, kolom pencarian `#F5EFE6`, kontrol filter `#E8DFCA`, dan daftar transaksi `#7895B2`.
- Analitik: kartu rasio tabungan dan grafik memakai `#AEBDCA` sebagai warna pendukung; kartu arus kas memakai gradasi `#435F7B` ke `#AEBDCA`, dan rincian kategori `#7895B2`.
- Halaman Pengaturan mempertahankan warna kartu yang sudah ada; navbar tetap mengikuti warna global.
- Teks menyesuaikan warna kartu untuk menjaga kontras; indikator pemasukan/pengeluaran tetap hijau/merah.

### Gelap

- Latar utama: `#1D2939`; permukaan: `#27374D`.
- Garis dan hover: `#526D82`.
- Aksen: `#9DB2BF`; teks utama: `#DDE6ED`; teks sekunder: `#9DB2BF`.

Indikator pemasukan dan pengeluaran mempertahankan warna semantik hijau dan merah.

## Menjalankan aplikasi

1. Buka folder proyek di editor atau terminal.
2. Jalankan melalui server lokal yang mendukung HTTPS atau `localhost`. Contoh dengan Python: `python -m http.server 8000`.
3. Buka `http://localhost:8000` di browser modern. Service Worker dan instalasi PWA membutuhkan secure context, yaitu HTTPS atau localhost.

Untuk menggunakan PWA, pilih **Install** pada prompt/browser jika tersedia. Pada iOS, buka situs melalui Safari, ketuk **Bagikan**, lalu pilih **Add to Home Screen**. Setelah app shell termuat dan tersimpan di cache, aplikasi dapat dibuka offline. Tailwind CDN dan font eksternal dapat memerlukan koneksi saat pertama kali dimuat.

## Penyimpanan dan backup

SakuKu mencoba menghubungkan Supabase secara otomatis dan tetap mencadangkan data di browser. Jika offline atau koneksi gagal, aplikasi memakai `localStorage`. URL dan Publishable Key dapat diubah di Pengaturan. Database perlu memiliki tabel `transactions` dengan kolom `id`, `type`, `amount`, `category`, `note`, dan `date`, serta kebijakan RLS yang mengizinkan operasi aplikasi.

Untuk Smart Input AI dan Tanya AI, buat Gemini API Key di [Google AI Studio](https://aistudio.google.com/) lalu masukkan di Pengaturan. Key disimpan pada `localStorage` browser ini, bukan di berkas proyek. Kedua fitur memakai Gemini `gemini-3.5-flash-lite` dan memerlukan internet. Nama AI, profil/memori pengguna, persona AI, serta 30 pesan chat terakhir juga tersimpan di `localStorage` perangkat ini. Tanya AI menyusun konteks keuangan terbaru dari state aplikasi (Supabase saat tersambung, dengan transaksi lokal sebagai fallback) setiap kali pesan dikirim.

Data disimpan pada browser/perangkat yang digunakan dan tidak otomatis tersinkron ke perangkat lain. Gunakan **Pengaturan → Ekspor CSV** untuk laporan tabel atau **Backup JSON** untuk memulihkan transaksi dan kategori. Simpan file backup JSON dengan aman sebelum menghapus data browser.
