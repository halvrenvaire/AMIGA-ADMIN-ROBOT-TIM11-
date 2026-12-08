# Panduan Domain dan DNS untuk AMIGA Robot Admin (dari nol)

Untuk klien yang **belum punya domain**. Hasil akhirnya: AMIGA bisa dibuka di alamat seperti `https://amiga.namaklien.com` dengan gembok HTTPS, bukan `http://203.0.113.10`.

**Kenapa perlu domain:** tanpa domain, sertifikat HTTPS gratis (Let's Encrypt) tidak bisa dipasang, jadi password login dan file invoice dikirim tanpa enkripsi. Browser juga menandai halaman "Not secure", dan alamat IP berubah bila VPS dipindah.

## Ringkasan

| Langkah | Yang dilakukan | Waktu |
| --- | --- | --- |
| 1 | Pilih nama dan ekstensi domain | 10 menit |
| 2 | Beli domain di registrar | 15 menit (+ verifikasi dokumen untuk `.co.id`, 1–3 hari kerja) |
| 3 | Buat A record subdomain `amiga` ke IP VPS | 5 menit |
| 4 | Tunggu DNS menyebar dan cek | 5 menit – beberapa jam |
| 5 | Jalankan skrip deploy dengan `DOMAIN` (HTTPS otomatis) | 10 menit |
| 6 | Perpanjangan domain dan sertifikat | tahunan / otomatis |

## 1. Pilih nama dan ekstensi

Disarankan memakai **subdomain** dari domain perusahaan, mis. `amiga.namaklien.co.id`. Bila perusahaan sudah punya domain (dipakai untuk website atau email), **lewati langkah 2**: cukup minta pengelola domain itu menambah A record di langkah 3.

Bila belum punya domain sama sekali:

| Ekstensi | Cocok untuk | Dokumen saat daftar (aturan PANDI / registrar) |
| --- | --- | --- |
| `.co.id` | Perusahaan berbadan hukum di Indonesia (paling meyakinkan) | KTP/paspor pendaftar + **NIB** perusahaan (dan sertifikat merek bila nama domain memakai merek) |
| `.id`, `.biz.id`, `.my.id` | Usaha/perorangan, proses cepat | Tidak perlu dokumen khusus |
| `.com` | Umum, internasional | Tidak perlu dokumen |

Tips nama: pendek, mudah dieja lewat telepon, tanpa tanda hubung berlebihan, sama dengan nama perusahaan.

## 2. Beli domain di registrar

Registrar = toko domain. Pilih registrar resmi PANDI untuk `.id` (mis. Hostinger, Niagahoster, Rumahweb, IDCloudHost, Domainesia, Exabytes) atau registrar internasional untuk `.com` (mis. Cloudflare Registrar, Namecheap).

1. Cari nama di situs registrar → pilih ekstensi → masukkan keranjang. **Tidak perlu** membeli hosting, email, atau paket website; AMIGA berjalan di VPS sendiri.
2. Isi data pemilik domain atas nama **perusahaan klien** (bukan nama vendor/developer), dengan email kantor yang dipegang jangka panjang.
3. Aktifkan **perpanjangan otomatis (auto-renew)** dan **kunci domain (domain lock)** bila tersedia.
4. Untuk `.co.id`/`.web.id`: unggah dokumen di panel registrar, tunggu verifikasi.
5. Simpan akses akun registrar di password manager kantor. Siapa pun yang memegang akun ini bisa mengarahkan domain ke server lain.

## 3. Arahkan subdomain ke VPS (A record)

Cari IP publik VPS di panel penyedia VPS (atau di VPS: `curl -4 -s https://ifconfig.me`).

Di panel registrar → **DNS / Kelola DNS / DNS Zone Editor** → **Tambah record**:

| Type | Name / Host | Value / Points to | TTL |
| --- | --- | --- | --- |
| `A` | `amiga` | IP publik VPS, mis. `203.0.113.10` | 3600 (atau bawaan) |

- `Name = amiga` menghasilkan `amiga.namaklien.co.id`. Untuk memakai domain utama tanpa subdomain, isi `@`.
- Bila VPS punya IPv6 publik, boleh tambah record `AAAA` dengan nama yang sama. Bila ragu, cukup `A`.
- **Jangan** mengubah record `MX` atau record lain yang sudah ada; itu untuk email perusahaan.

**Memakai Cloudflare** (opsional, untuk DNS cepat dan perlindungan): saat menambah record, set **Proxy status = DNS only (awan abu-abu)** dulu sampai sertifikat HTTPS terpasang di langkah 5. Setelah berhasil, boleh dinyalakan (awan oranye) dengan **SSL/TLS mode = Full (strict)**, dan batas unggah Cloudflare paket gratis (100 MB per permintaan) cukup untuk satu unggahan AMIGA bila tiap file ≤ 10 MB dan total ≤ 100 MB; untuk unggahan Reimburse 20 × 10 MB, biarkan *DNS only*.

## 4. Tunggu dan cek penyebaran DNS

Dari laptop atau VPS:

```bash
dig +short amiga.namaklien.co.id      # atau: nslookup amiga.namaklien.co.id
```

Hasil harus sama dengan IP VPS. Biasanya beberapa menit; bisa sampai beberapa jam bila TTL lama atau baru beli domain. Bisa juga dicek di https://dnschecker.org.

Pastikan port **80 dan 443** terbuka di firewall penyedia VPS (security group / firewall panel) dan tidak dipakai aplikasi lain.

## 5. Deploy dengan domain (HTTPS otomatis)

```bash
cd /opt/amiga
sudo DOMAIN=amiga.namaklien.co.id LETSENCRYPT_EMAIL=it@namaklien.co.id ENABLE_UFW=1 bash scripts/deploy_vps.sh
```

Skrip memasang nginx untuk domain itu, meminta sertifikat Let's Encrypt (`certbot --nginx --redirect`), mengalihkan `http://` ke `https://`, dan mengisi `FRONTEND_URL`/`CORS_ORIGINS` di `backend/.env`.

Docker: isi `SITE_ADDRESS=amiga.namaklien.co.id` di `.env`, lalu `docker compose up -d` (Caddy mengurus sertifikat).

Cek: buka `https://amiga.namaklien.co.id` → gembok tampil → login.

**Sudah deploy tanpa domain sebelumnya?** Cukup jalankan ulang perintah di atas; data tidak berubah. Pengguna perlu membuka alamat baru, dan tautan di pesan bot Telegram otomatis memakai domain.

## 6. Perpanjangan

| Apa | Kapan | Yang dilakukan |
| --- | --- | --- |
| Domain | Tahunan | Auto-renew di registrar; pastikan kartu pembayaran masih berlaku. Domain kedaluwarsa = aplikasi tidak bisa dibuka |
| Sertifikat HTTPS | Tiap ±60 hari | Otomatis oleh `certbot.timer`. Cek: `sudo certbot renew --dry-run`. Butuh port 80 terbuka dan koneksi keluar ke Let's Encrypt |

## Troubleshooting

| Gejala | Penyebab dan solusi |
| --- | --- |
| `dig` belum menampilkan IP VPS | DNS belum menyebar, salah nama host (mis. menulis `amiga.namaklien.co.id` di kolom Name padahal panel menambahkan domain otomatis), atau record dibuat di registrar padahal nameserver domain ada di Cloudflare/penyedia lain. Cek nameserver: `dig +short NS namaklien.co.id` |
| certbot: `Timeout during connect` / `unauthorized` | Port 80 tertutup di firewall VPS, A record belum ke IP VPS, atau Cloudflare proxy (awan oranye) masih menyala |
| certbot: `too many certificates` | Terlalu sering mencoba; tunggu 1 jam (batas Let's Encrypt), perbaiki penyebabnya dulu |
| Browser: "Not secure" walau domain jalan | Skrip dijalankan dengan `DOMAIN` tanpa `LETSENCRYPT_EMAIL`. Jalankan ulang dengan keduanya |
| Login gagal setelah pindah ke domain | Buka dari alamat `https://domain` (bukan IP). Bila masih gagal, cek `CORS_ORIGINS` di `backend/.env` sama dengan alamat domain |

## Referensi

- Persyaratan domain .id (PANDI, lewat registrar): https://www.hostinger.com/support/8650182-requirements-to-register-id-domains-at-hostinger/
- Let's Encrypt: https://letsencrypt.org/getting-started/
