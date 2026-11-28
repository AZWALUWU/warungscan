# WarungScan

PWA pencatatan belanja dari struk. Ambil foto, periksa hasil OCR, lalu simpan transaksi dan lihat ringkasan per bulan.

**Live:** [warungscan.pages.dev](https://warungscan.pages.dev) · **Portfolio:** [AZWALUWU](https://github.com/AZWALUWU)

## Screenshots

| Landing page | Ringkasan transaksi |
| --- | --- |
| ![Landing page WarungScan](screenshots/landing.png) | ![Ringkasan transaksi WarungScan](screenshots/dashboard.png) |

## Fitur

- OCR struk Indonesia dan Inggris di browser memakai Tesseract.js.
- Periksa dan koreksi nama toko, tanggal, dan total sebelum menyimpan.
- Tambah atau edit transaksi dan rincian barang secara manual.
- Ringkasan bulanan per kategori dan pencarian riwayat.
- Transaksi disimpan lokal di browser melalui `localStorage`.
- PWA bisa dipasang dari browser; shell dan aset aplikasi di-cache untuk akses offline setelah kunjungan pertama.

## Privasi dan batasan

Foto struk diproses di perangkat, tidak diunggah ke server. Data transaksi hanya tersimpan di browser perangkat tersebut. Menghapus data situs/browser dapat menghapus catatan. Sinkronisasi Cloudflare D1 belum terhubung ke aplikasi. OCR dapat keliru; tinjau hasil sebelum menyimpan. Model OCR perlu diunduh ketika pertama kali digunakan.

## Teknologi

React, TypeScript, Vite, Tesseract.js, Cloudflare Workers, Cloudflare D1.

## Menjalankan lokal

Persyaratan: Node.js 20.19+ atau 22.12+.

```sh
npm install
npm run dev
```

Build produksi dan pemeriksaan tipe:

```sh
npm run build
```

Lint:

```sh
npm run lint
```

## Deploy Cloudflare Worker

Atur binding D1 pada `wrangler.toml`, lalu:

```sh
npx wrangler d1 migrations apply warungscan --remote
npm run deploy
```

Worker melayani API dan aset dari `dist/`. Endpoint API tersedia di `/api`; aplikasi saat ini belum menggunakan endpoint transaksi tersebut.

## Lisensi

Belum ditentukan.
