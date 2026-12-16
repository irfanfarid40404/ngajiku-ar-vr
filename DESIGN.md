# DESIGN.md — Sistem Desain NGAJIKU (Selaras dengan `ngajiqu-landing`)

Dokumen ini mendefinisikan arah desain UI untuk aplikasi Web AR edukasi huruf Hijaiyah **NGAJIKU**, diselaraskan dengan identitas visual dan sistem desain pada `ngajiqu-landing` (`tokens.css`, `index.css`, `Hero.jsx`, `Navbar.jsx`, `Footer.jsx`).

---

## 1. Identitas & Karakter Produk

- **Nama Produk**: NGAJIKU (Edukasi Huruf Hijaiyah Web AR)
- **Karakter**: Ramah, terarah, modern-islami, bersih, dan fokus pada keterbacaan huruf Arab maupun antarmuka belajar.
- **Liveliness Dials** (`antislop`):
  - **ENERGY**: `2` (tegas melalui kontras teal-putih, kartu hero berpola geometris Islami, dan tipografi heading yang kuat)
  - **RHYTHM**: `2` (variasi komposisi antara hero berbingkai, daftar alur belajar 2 kolom, grid 28 huruf RTL, dan panggung AR)
  - **MOTION**: `1` (transisi hover/focus yang halus dan umpan balik interaksi yang terukur, tanpa animasi berulang tanpa henti; mendukung `prefers-reduced-motion`)

---

## 2. Palet Warna (Color Tokens)

Dibatasi pada 2 warna inti (Teal Brand & Netral Slate) + 1 aksen hangat (Amber) sesuai aturan palet:

### Core Brand (Ngajiku Teal)
- `--brand-50`: `#EBF8F6` (permukaan lembut / hover kartu / sunken surface)
- `--brand-100`: `#DDF3EF` (latar kartu hero berpola geometris)
- `--brand-200`: `#B9DDD7` (border kartu hero & elemen beraksen brand)
- `--brand-300`: `#9BD6CE` (border tag program belajar)
- `--brand-500`: `#039B8F` (warna brand utama untuk highlight heading, border aktif, dan aksen utama)
- `--brand-600`: `#028379` (tombol primer dengan kontras teks putih >= 4.5:1 WCAG AA)
- `--brand-700`: `#038073` (teks label pada tag lembut & hover tombol primer)
- `--brand-800`: `#02665C` (teks judul brand di atas latar lembut & shadow edge)
- `--brand-900`: `#024E46` (permukaan panggung gelap / AR placeholder)
- `--brand-950`: `#012B27` (surface stage terdalam)

### Neutral (Slate)
- `--surface-page`: `#FBFBFC` (latar utama halaman)
- `--surface-card`: `#FFFFFF` (latar kartu & navbar)
- `--surface-footer`: `#020617` (`slate-950`, latar footer gelap seperti `Footer.jsx`)
- `--ink`: `#0F172A` (`slate-900`, teks utama)
- `--ink-body`: `#334155` (`slate-700`, teks isi & link navigasi)
- `--ink-muted`: `#64748B` (`slate-500`, teks sekunder & keterangan)
- `--ink-hero`: `#315B56` (teks deskripsi di atas kartu hero `#DDF3EF`)
- `--line`: `#E2E8F0` (`slate-200`, garis batas kartu dan pemisah halus)

### Accent (Warm Amber)
- `--accent`: `#B45309` (teks badge pelafalan & angka urutan)
- `--accent-soft`: `#FBEDD6` (latar badge pelafalan / peringatan ringan)

### Semantic States
- Info / Sukses: latar `#EBF8F6`, teks `#024E46`, border `#B9DDD7`
- Warning: latar `#FBEDD6`, teks `#92400E`, border `#FDE68A`
- Error: latar `#FEE2E2`, teks `#991B1B`, border `#FECACA`

---

## 3. Tipografi

Menggunakan kombinasi font yang sama dengan `ngajiqu-landing/src/app/layout.jsx`:

- **Heading (`--font-heading`)**: `Outfit` (weight 600, 700, 800, 900) dengan tracking rapat (`-0.025em` s.d. `-0.035em`).
- **Body / UI (`--font-sans`)**: `DM Sans` (weight 400, 500, 600, 700) dengan `letter-spacing: -0.01em` dan `line-height: 1.55`.
- **Huruf Arab (`--font-arabic`)**: `Scheherazade New` (fallback `Amiri`, `Noto Naskh Arabic`, serif), `direction: rtl`, `font-style: normal`, `letter-spacing: normal`.

---

## 4. Bentuk, Elevasi & Efek (Radius, Shadow, Glass)

- **Border Radius**:
  - `--radius-sm`: `10px` (input, status banner, badge)
  - `--radius-md`: `14px` / `16px` (tombol, kartu huruf kecil, quick-try item)
  - `--radius-lg`: `24px` / `26px` (hero card, panel, modal, AR stage)
  - `--radius-pill`: `999px` (hanya untuk floating navbar pill & tag kategori)
- **Shadow (Selektif)**:
  - Navbar pill: `0 10px 30px -6px rgba(15, 23, 42, 0.10)`
  - Hero showcase card: `0 20px 50px rgba(2, 102, 92, 0.12)`
  - Modal dialog: `0 24px 48px rgba(15, 23, 42, 0.22)`
- **Glassmorphism (Maksimal 2 elemen)**:
  1. Floating pill navbar (`rgba(255, 255, 255, 0.95)` + `backdrop-filter: blur(12px)`)
  2. HUD deteksi AR di atas umpan kamera (`rgba(255, 255, 255, 0.92)` + `backdrop-filter: blur(8px)`)

---

## 5. Struktur & Komponen Utama

1. **Floating Pill Navbar**
   - Mengikuti pola `Navbar.jsx`: kontainer kapsul putih mengambang di atas (`max-width: 1152px`, `border-radius: 999px`, border `#E2E8F0`).
   - Brand mark ikon huruf `ن` berlatar `#039B8F` + tulisan `Ngajiku` (`Outfit`, bold).
   - Navigasi view: `Beranda`, `Belajar Hijaiyah`, `AR Scanner` (link aktif berwarna `#039B8F` atau pill aktif `#EBF8F6` dengan teks `#02665C`).
2. **Halaman Beranda (`#view-home`)**
   - **Header Hero**: Judul besar terpusat 2 warna (`Belajar Hijaiyah` dalam `#0F172A`, `Lebih Terarah` dalam `#039B8F`), mengikuti struktur `Hero.jsx`.
   - **Hero Feature Card**: Kartu besar `rounded-[26px]` berlatar `#DDF3EF` dengan border `#B9DDD7` dan motif pola bintang geometris Islami SVG tipis (`#039B8F`). Berisi deskripsi ringkas + CTA (`Mulai Belajar`, `Buka AR Scanner`), spesimen huruf Arab (`ا ب ت`) di tengah, serta tag fitur di sisi kanan.
   - **Alur Belajar & Coba Audio**: 2 kolom di bawah hero (kiri: langkah belajar terstruktur; kanan: panel coba putar audio MP3 `Alif`, `Ba`, `Ta` dengan banner status).
3. **Halaman Belajar Hijaiyah (`#view-learn`)**
   - Header halaman + toolbar pencarian huruf dengan label eksplisit dan penghitung jumlah huruf.
   - Grid 28 huruf Hijaiyah (arah RTL) dengan kartu putih berborder `#E2E8F0`, hover border `#039B8F` & latar `#EBF8F6`.
   - State kosong (`#hijaiyah-empty`) dengan tombol reset pencarian.
   - Modal detail huruf (`#letter-modal`) dengan tampilan huruf Arab besar, pelafalan, kotak makhraj, tombol putar audio, dan dukungan tutup via `Escape`.
4. **Halaman AR Scanner (`#view-ar`)**
   - Layout 2 kolom: kiri panggung kamera AR (`#024E46` placeholder sebelum kamera aktif + HUD hasil deteksi + tombol kontrol kamera), kanan panel panduan langkah scan & status marker AR.
5. **Footer Gelap**
   - Mengikuti `Footer.jsx`: latar `#020617` (`slate-950`), teks `#94A3B8`, ringkasan platform NGAJIKU dan navigasi cepat.
