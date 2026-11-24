# Design System — Angkringan Hiphop POS

Sumber: file Figma `angkringan-wireframe-and-mockup-v2.fig` (isi aktualnya desain **v6 "Brand Responsive"**), diekstrak dengan `fig2json`. File `design-system/angkringan-hiphop/MASTER.md` di folder lama **sudah usang** (palet merah + Playfair/Karla) dan tidak dipakai.

## Warna

| Peran | Hex | CSS var |
|---|---|---|
| Background / krem | `#fbf7ee` | `--bg` |
| Surface / kartu | `#ffffff` | `--surface` |
| Teks utama / hijau tua | `#24372b` | `--ink` |
| Teks sekunder | `#687267` | `--muted` |
| Garis / divider | `#dde6d5` | `--line` |
| Brand | `#15472e` | `--brand` |
| Brand hover / aksen hijau | `#1e603b` | `--brand-2` |
| Aksen oranye | `#c94f2d` | `--accent` |
| Soft / krem gelap | `#f2ebdd` | `--soft` |
| Slate (teks netral) | `#0f172a` | `--slate` |
| Slate muted | `#475569` | `--slate-muted` |
| Border netral | `#cbd5e1` | `--border` |

## Tipografi

- Utama: **Inter** (Regular / Semi Bold / Medium / Bold)
- Kode & angka struk: **Courier Prime**
- Aksen: **Nunito**

## Layout

- Desktop: sidebar kiri tetap + konten; keranjang POS di kolom kanan.
- Mobile (<768px): header + bottom navigation (Kasir / Riwayat / Rekap untuk kasir; Ringkasan / Rekap / Riwayat / Menu / Akun untuk owner).
- Breakpoint: 375, 768, 1024, 1440 px. Tanpa horizontal scroll di mobile.
- Kartu: radius 16px, border 1px, shadow halus; hover 150–300ms.
- Fokus keyboard terlihat; `prefers-reduced-motion` dihormati.

## Daftar layar

Kasir: Login, POS, Pembayaran Tunai, Pembayaran QRIS (foto bukti), Sukses, Riwayat, Rekap.
Owner: Ringkasan, Rekap, Riwayat, Menu, Tambah Menu, Edit Menu, Akun Kasir, Tambah Akun, Edit Akun, Pengaturan.
Semua layar punya versi mobile (16 frame di Figma).
