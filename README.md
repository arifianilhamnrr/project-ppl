# Angkringan Hiphop POS

Aplikasi POS (point of sale) untuk Angkringan Hiphop. Satu codebase untuk **Windows, macOS, Android, iOS (simulator)** memakai **Tauri 2 + React/TS**, dengan seluruh logika bisnis di **Rust murni** (`pos-core`) dan SQLite lokal (offline).

Status: **Fase 0–3 selesai dan terverifikasi**. Lihat `PLAN.md` di folder induk untuk rencana lengkap dan `CONTRACT.md` untuk kontrak antar-komponen.

## Hasil build (terverifikasi 25 Nov 2026)

| Platform | Artefak | Status |
|---|---|---|
| Core Rust | `cargo test -p pos-core` | 12 test lulus, clippy/fmt bersih |
| UI web | `npm run build` | sukses (CSS 25,8 kB, JS 295,8 kB / gzip 88 kB) |
| macOS | `target/release/bundle/macos/Angkringan Hiphop POS.app` | 4,77 MB |
| macOS | `target/release/bundle/dmg/Angkringan Hiphop POS_0.1.0_x64.dmg` | 2,38 MB |
| Android | `apps/tauri/src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-debug.apk` | 23 MB, sudah di-sign debug (siap install) |
| iOS | `apps/tauri/src-tauri/gen/apple/angkringan-pos.xcodeproj` | project di-generate; buka di Xcode untuk Simulator |

Catatan iOS: `tauri ios build` gagal saat archive karena `xcodebuild` memilih SDK `iphoneos` dan `ARCHS` kosong pada mesin ini. Untuk **testing tampilan**, jalankan target Simulator lewat Xcode, atau buka preview browser pada lebar 375 px — UI sudah diverifikasi di kedua mode.Distribusi App Store/TestFlight memerlukan Apple Developer Program & signing.

## Struktur

```
crates/pos-core/        Mesin Rust: domain, DB, auth, order, rekap, struk ESC/POS
apps/tauri/
  src-tauri/            Perintah Tauri → pos-core, adapter printer
  src/                  Frontend React + TypeScript (16 layar, responsif)
```

## Cara jalankan (setelah build selesai)

```sh
cd angkringan-pos
cargo test -p pos-core                 # test logika bisnis
cd apps/tauri && npm install && npm run tauri dev   # desktop
```

Frontend juga bisa dibuka di browser biasa (`npm run build && npm run preview`) — memakai fallback localStorage, tanpa Rust/Tauri.

## Akun awal (seed)

| Role | Username | Password |
|---|---|---|
| Owner | `owner` | `owner123` |
| Kasir | `kasir` | `kasir123` |

Ganti password setelah login pertama untuk pemakaian nyata.

## Printer struk

`pos-core` menghasilkan byte ESC/POS yang sama di semua platform. Mode printer di Pengaturan:
- `none` — tidak mencetak
- `network` — TCP ke host:port (umum 9100)
- `serial` — port serial/USB (desktop & Android OTG; butuh adapter)

## Pengujian & dokumentasi

Laporan lengkap mengikuti format `Dokumen Pengujian MYLAB.pdf`:
- `laporan/Dokumen Pengujian Angkringan POS.pdf` (15 halaman, portrait, Times New Roman)
- `laporan/Dokumen Pengujian Angkringan POS.docx` (Word, format tabel hasil mengikuti MYLAB)
- `laporan/Dokumen Pengujian Angkringan POS.md`
- Sumber data: `laporan/build_report.py`; generator PDF: `laporan/build_report_final.py`; generator Word: `laporan/build_report_docx.py`

Cara mengulang pengujian:
```sh
cargo test                                        # 12 unit + 12 acceptance
cd apps/tauri && node scripts/test-api.mjs        # 7 skenario UI fallback
cd apps/tauri && npm run build                    # verifikasi tsc + vite
```
Hasil laporan final: 22 test case, 41 skenario, semuanya **Pass**. Termasuk 6 test case dari dokumen lama (pemesanan menu, validasi jumlah, penyajian minuman Panas/Dingin, perhitungan total, pembayaran tunai).

## Rencana platform

Fase 0–1: core + test. Fase 2: desktop (macOS → Windows). Fase 3: Android APK. Fase 4: iOS Simulator (tampilan). Fase 5: hardening.
