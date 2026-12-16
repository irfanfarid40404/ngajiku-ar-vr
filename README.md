# NGAJIKU

Aplikasi edukasi anak untuk belajar **28 huruf Hijaiyah** berbasis **Web Augmented Reality (AR)** menggunakan HTML, CSS, JavaScript, Vite, MindAR.js, A-Frame, dan HTML5 Audio.

---

## Fitur Utama

1. **Halaman Beranda**
   - Logo NGAJIKU, judul *"Belajar Hijaiyah Jadi Menyenangkan"*, dan deskripsi singkat.
   - Tombol pintas **Mulai Belajar** dan **Mulai AR**.
2. **Halaman Belajar Hijaiyah**
   - Grid interaktif berisi **28 huruf Hijaiyah** (Alif sampai Ya).
   - Klik kartu untuk membuka detail huruf (huruf Arab, nama huruf, cara baca, makhraj singkat) dan memutar audio pelafalan.
3. **Halaman AR Scanner**
   - Image tracking menggunakan **MindAR.js** + **A-Frame**.
   - Mendukung pengujian 1 kartu **Alif** (`public/markers/alif.mind`) maupun sistem lengkap **28 huruf** (`public/markers/targets.mind`).
   - Menampilkan visual kartu Arab 3D di atas marker, nama huruf, tombol putar audio pelafalan, petunjuk pemindaian, serta penanganan izin kamera yang ditolak.
4. **HTML5 Audio**
   - Memutar file `.mp3` dari `public/audio/`.
   - Jika file audio belum tersedia, aplikasi menampilkan pemberitahuan yang jelas dan tidak memalsukan pemutaran suara.

---

## Struktur Folder

```text
ngajiku/
├── public/
│   ├── audio/              # Tempat file MP3 pelafalan (alif.mp3 - ya.mp3)
│   └── markers/            # Tempat file marker MindAR (alif.mind / targets.mind)
│       └── kartu-alif.svg  # Contoh desain kartu Alif untuk dikompilasi ke .mind
├── src/
│   ├── css/
│   │   └── style.css       # Desain UI emerald green, putih, dan cream
│   ├── js/
│   │   ├── hijaiyah.js     # Data 28 huruf Hijaiyah (index 0 - 27)
│   │   ├── audio.js        # Pengelola HTML5 Audio & cek ketersediaan MP3
│   │   └── ar.js           # Integrasi MindAR.js + A-Frame & penanganan kamera
│   └── main.js             # Entry point aplikasi & navigasi halaman
├── index.html
├── package.json
└── README.md
```

---

## Cara Instalasi & Menjalankan Lokal

### 1. Prasyarat
- **Node.js** (disarankan v18+) dan **npm**.

### 2. Instalasi
Masuk ke folder project lalu instal dependensi:

```bash
cd ngajiku
npm install
```

> Catatan: Jika sistem Anda tidak memiliki library native `canvas` (`pkg-config`/`pixman`) saat instalasi `mind-ar`, jalankan:
> ```bash
> npm install --ignore-scripts
> ```

### 3. Menjalankan Mode Pengembangan
```bash
npm run dev
```
Buka URL lokal yang ditampilkan Vite (biasanya `http://localhost:5173`).

### 4. Build Produksi
```bash
npm run build
npm run preview
```

> **Catatan Akses Kamera di HP:**
> Browser modern mewajibkan **HTTPS** (kecuali `localhost`) untuk mengakses kamera. Jika ingin menguji langsung dari HP di jaringan lokal, jalankan `npm run dev -- --host` lalu gunakan HTTPS tunnel (seperti Cloudflare Tunnel / ngrok) atau gunakan `localhost` di browser laptop/desktop.

---

## Cara Menambahkan Audio MP3 (`public/audio/`)

Aplikasi membaca file MP3 sesuai `id` huruf di `src/js/hijaiyah.js`. Letakkan file MP3 pada folder `public/audio/` dengan nama berikut:

- `alif.mp3`, `ba.mp3`, `ta.mp3`, `tsa.mp3`, `jim.mp3`, `ha.mp3`, `kha.mp3`
- `dal.mp3`, `dzal.mp3`, `ra.mp3`, `zai.mp3`, `sin.mp3`, `syin.mp3`, `shad.mp3`
- `dhad.mp3`, `tha.mp3`, `zha.mp3`, `ain.mp3`, `ghain.mp3`, `fa.mp3`, `qaf.mp3`
- `kaf.mp3`, `lam.mp3`, `mim.mp3`, `nun.mp3`, `wau.mp3`, `haa.mp3`, `ya.mp3`

Jika file MP3 belum ada, aplikasi akan menampilkan pemberitahuan bahwa audio belum tersedia.

---

## Cara Menambahkan Marker AR (`public/markers/`)

MindAR.js membutuhkan file marker hasil kompilasi berformat `.mind`.

### Tahap 1: Uji 1 Kartu Alif (`alif.mind`)
1. Siapkan gambar kartu Alif (Anda dapat mengekspor `public/markers/kartu-alif.svg` ke PNG/JPG).
2. Buka **MindAR Image Target Compiler**: https://hiukim.github.io/mind-ar-js-doc/tools/compile/
3. Unggah gambar kartu Alif, klik **Start**, lalu unduh hasilnya (`targets.mind`).
4. Ubah nama file menjadi `alif.mind` dan simpan ke `public/markers/alif.mind`.
5. Buka halaman **AR Scanner** di aplikasi NGAJIKU dan arahkan kamera ke gambar kartu Alif.

### Tahap 2: Sistem 28 Huruf (`targets.mind`)
1. Siapkan 28 gambar kartu huruf Hijaiyah (PNG/JPG).
2. Buka **MindAR Image Target Compiler** dan unggah ke-28 gambar **berurutan sesuai indeks 0 sampai 27** pada `src/js/hijaiyah.js`:
   - `0`: Alif, `1`: Ba, `2`: Ta, `3`: Tsa, ..., `27`: Ya.
3. Kompilasi lalu simpan file hasil unduhan sebagai `public/markers/targets.mind`.
4. Aplikasi akan otomatis memprioritaskan `targets.mind` untuk memindai seluruh 28 huruf Hijaiyah.
