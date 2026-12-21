# CMS

CMS ringan di Cloudflare Worker + D1. Gratis untuk situs usaha,
landing page, katalog, dan artikel. R2 tidak wajib dan tidak dibuat,
jadi install tidak meminta kartu pembayaran.

> Klik tombol di bawah untuk install CMS ini ke akun Cloudflare Anda.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/masaan-id/masaan-cms)

## Install (pengguna final)

1. Klik tombol **Deploy to Cloudflare** di atas.
2. Login Cloudflare dan GitHub/GitLab bila diminta. Cloudflare
   menyalin repo ini ke akun Anda, membuat Worker + database D1,
   dan memasang binding-nya otomatis.
3. Saat diminta `INSTALL_SECRET`, isi **satu** teks acak panjang
   minimal 32 karakter dari password manager. Simpan baik-baik dan
   jangan dibagikan. Hanya secret ini yang wajib; kunci backup dan
   2FA diturunkan darinya secara terpisah.
4. Klik deploy dan tunggu sampai selesai. Skema database dipasang
   otomatis (migrasi saat deploy, dan Worker memeriksa ulang secara
   aman bila database masih kosong).
5. Buka alamat Worker Anda, lalu buat admin pertama lewat alamat
   berikut. Ganti `SECRET-ANDA` dengan `INSTALL_SECRET` tadi:

   `https://alamat-worker-anda.workers.dev/admin/#setup_token=SECRET-ANDA`

   Isi nama situs, username, email, dan kata sandi admin. Sesudah
   admin pertama dibuat, setup terkunci permanen dan token itu tidak
   bisa dipakai lagi untuk membuat admin lain.
6. Masuk dashboard di `/admin/`. Tiga template gratis bagus
   (Kuliner, Bengkel, Barbershop) langsung terpasang; edit isinya.
   Template premium dan fitur bisnis dibuka lewat menu
   **Aktifkan Pro** di pojok bawah kiri dashboard: masukkan kode
   lisensi dari penjual (Template Premium Rp49.000, Fitur Bisnis
   Rp79.000, Paket Lengkap Rp99.000, sekali bayar per situs).

Jangan mengganti `INSTALL_SECRET` sesudah backup atau 2FA dibuat,
karena kunci enkripsinya diturunkan dari secret tersebut. Bila secret
hilang sebelum admin pertama dibuat, ganti secret Worker di dashboard
Cloudflare lalu ulangi langkah 5 dengan secret baru.

## Custom domain

1. Di dashboard Cloudflare buka **Workers & Pages**, pilih Worker
   CMS Anda.
2. Buka **Settings → Domains & Routes → Add → Custom Domain**.
3. Masukkan domain/subdomain Anda (misalnya `www.contoh.com` atau
   `cms.contoh.com`) dan ikuti petunjuknya. Domain harus berada di
   akun Cloudflare yang sama agar DNS dan sertifikat HTTPS otomatis.
4. Sesudah aktif, dashboard tersedia di `https://domain-anda/admin/`.

## Catatan gratis dan batas aman

- Worker + D1 paket gratis; R2 tidak dibuat dan tidak wajib.
- Media terkompresi dibatasi 512 KiB/file, total 100 MiB/500 file.
- Backup terenkripsi dibatasi 1,5 MB/file, total 10 MB.
- Batas itu jauh di bawah batas database D1 gratis 500 MB per
  database, dan CMS menolak tambahan dengan pesan jelas sebelum
  membengkak. Tidak ada upgrade berbayar otomatis.

## Untuk pengembang

- `worker.js` — backend Worker + API + auto-migrasi skema aman.
- `assets/` — dashboard dan front-end empat template niche.
- `migrations/0001_initial.sql` — skema D1 awal (sama dengan
  `schema.sql`); script `deploy` memasangnya sebelum deploy.
- `.dev.vars.example` — daftar secret install (hanya
  `INSTALL_SECRET`).
