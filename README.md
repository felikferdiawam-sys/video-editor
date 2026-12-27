# 🎬 VidEdit Web — Editor Video seperti CapCut (di Browser)

> **Versi aplikasi: v1.12** — label versi tampil di samping judul aplikasi.
> Setiap ada perubahan rilis, angka terakhirnya naik (v1.12 → v1.13 → v1.14 …) lewat konstanta `APP_VERSION` di `index.html`.
> Dirancang khusus untuk **Chrome di komputer** (desktop), bukan untuk HP.

Editor video berbasis web yang berjalan langsung di **Chrome** — tanpa install, tanpa server.
Semua file diproses lokal di browser, jadi video kamu tidak di-upload ke mana pun.

## 🛡️ v1.12 — Stabil & Anti-Error

File ini adalah **satu file utuh** (`index.html`, semua CSS+JS di dalamnya) dengan struktur lengkap:
`State → Utilitas → Aset/Media → Timeline → Properti → Mesin Putar → Efek Suara → Ekspor → Init`.

Perlindungan terhadap bug:

- **Perbaikan jeda (v1.5)** — akar bug "jeda mengulang momen yang sama" ditemukan: elemen video yang sedang aktif dulu tidak pernah di-pause saat timeline dijeda, jadi ia jalan terus lalu ditarik balik setiap >0,4 detik. Kini saat jeda semua media langsung di-pause dan frame hanya di-seek **satu kali** ke posisi jeda (target diingat), sehingga gambar diam tepat di tempatnya
- **Penjaga error global** — kesalahan kecil pada satu fitur tidak lagi mematikan seluruh aplikasi; muncul pesan ramah, bukan halaman macet
- **Sinkronisasi media per-klip dalam try/catch** — satu elemen video/audio bermasalah tidak menghentikan elemen lain
- **Loop pemutaran tahan banting** — frame tetap jalan walau ada gangguan sesaat
- **Ekspor aman** — pemeriksaan dukungan `MediaRecorder`, audio gagal per-klip dilewati (bukan gagal total), dan finalisasi tidak bisa terpicu dua kali
- **Normalisasi klip** — proyek lama (JSON) dan undo/redo otomatis dilengkapi field yang kurang (pitch, fade, dll)
- **Inisialisasi per-fitur** — jika satu panel gagal dimuat, panel lain tetap berfungsi
- Pesan error pemuatan file yang jelas, bukan diam-diam gagal

## ✨ Fitur

- 📹 **Timeline ala CapCut** — track Video, Teks, dan Audio dengan playhead merah
- ✂️ **Potong (split)** klip tepat di posisi playhead — tombol ✂ Potong / `Ctrl+B`
- 🧊 **Freeze frame** — bekukan frame saat playhead selama 2 detik (tombol Freeze / `F`)
- ↔️ **Satu bar timeline** — di dalam satu area timeline ada banyak baris (lane); hasil Potong, Duplikat, dan Freeze bebas digeser ke menit mana pun dan dipindah antar-baris — seret ke atas/bawah melewati batas untuk membuat baris baru, jumlah baris menyesuaikan banyaknya tumpukan klip
- 🎚️ **Trim** dengan menyeret ujung kiri/kanan klip, atau lewat panel Properti
- ⧉ **Duplikat** & 🗑 **Hapus** klip, ↩ **Undo / Redo** (`Ctrl+Z`)
- 🔤 **Teks overlay** — judul, subtitle, label, neon; atur isi, warna, latar, font, ukuran, tebal/miring/garis bawah, perataan
- 😀 **Stiker emoji** dan stiker gambar (PNG transparan)
- 🎵 **Musik latar** — upload MP3/WAV, dengarkan pratinjau, atur volume per klip
- 🎚️ **Menu Audio & Pitch** — kecepatan presisi 0.25×–4×, pitch −12 sampai +12 semitone fade audio masuk/keluar, mute, dan reset audio
- 🔊 **Efek suara bawaan** — Hujan, Air Mengalir, Guntur, Petir, Kicau Burung, Katak, Angin, Ombak, Api Unggun, Lonceng, Whoosh, Gelembung. Dibuat langsung di browser (WebAudio), ditaruh di track Efek pada posisi playhead, bebas digeser/trim/diatur pitch-nya
- 🎨 **Filter** — Vivid, Hangat, Sejuk, Terang, Hitam Putih, Vintage, Dramatis
- ⏩ **Kecepatan** 0.25×–4× dan **volume** — di grup 🎚️ Audio, Kecepatan & Pitch (slider manual)
- 📐 **Rasio aspek** 16:9 (YouTube), 9:16 (TikTok/Reels), 1:1, 4:5 (Instagram)
- 🧩 **Properti simple & sejajar** — panel Properti kini ringkas berisi kartu Teks, Media, dan 🎚️ Audio/Kecepatan/Pitch yang sejajar beraturan; kecepatan dan pitch diatur dengan slider manual (preset dihapus), sedangkan durasi & posisi klip diatur langsung di timeline
- ⏯️ **Pratinjau real-time** di canvas — tombol **▶ Putar**, **⏸ Jeda** (berhenti tepat di detik itu; Putar melanjutkan dari titik yang sama), dan **⏹ Stop** (berhenti & kembali ke awal) di **toolbar timeline bawah** — tidak ada lagi menu putar di depan pratinjau, dan ukuran pratinjau mengikuti ukuran asli video di tengah area pratinjau — tidak diperbesar melewati resolusi video, dan di layar penuh tetap mengisi layar. **Garis merah playhead bisa diseret langsung** (ada pegangan tak terlihat di sepanjang garisnya) untuk menggeser posisi waktu dengan cepat; menyeret ruler juga tetap bisa. Di dalam satu area timeline kini ada **banyak baris (lane)**: seret badan klip ke atas/bawah untuk pindah baris atau membuat baris baru di atas/bawah, dan ke kiri/kanan untuk geser menit — jumlah baris menyesuaikan banyaknya tumpukan klip. Klik video pratinjau atau tekan `Space` untuk putar/jeda — Space hanya memicu sekali per tekanan (anti auto-repeat + debounce 300ms), dan elemen video ikut berhenti total saat jeda
- 🗑️ **Pustaka media bisa dipilih & dihapus** — klik kartu media/audio di panel kiri untuk memilihnya (bingkai merah), lalu tekan **Delete** untuk menghapusnya dari pustaka; klip di timeline yang memakai media itu ikut terhapus dan bisa kembali dengan Undo (`Ctrl+Z`)
- ⬆ **Ekspor video** (WebM/MP4 bila didukung Chrome) langsung terunduh
- 💾 **Simpan / buka proyek** sebagai file `.json` (metadata)

Pintasan: `Space` putar/jeda • `←` `→` geser 1 detik (Shift = 5 detik) • `Ctrl+D` duplikat • `Delete` hapus klip/media terpilih

## 💻 Responsif Khusus Komputer (Chrome Desktop)

Aplikasi ini **dirancang untuk Chrome di komputer** dan tidak dioptimalkan untuk HP — struktur menunya mengikuti lebar jendela komputer:

- **Layar lebar (≥1440px)** — layout penuh: menu • panel • pratinjau • properti, timeline lebar di bawah
- **Laptop standar (≤1440px)** — panel properti tetap lebar dengan kartu 2 kolom, tampilan tetap 4 kolom
- **Jendela kecil (≤1180px)** — panel lebih ringkas, subjudul logo disembunyikan
- **Jendela mini (≤980px)** — tetap 4 kolom: nama proyek & label tombol topbar disembunyikan (ikon saja), label track timeline mengecil dan track lebih pendek, agar editor tetap nyaman dipakai di jendela Chrome yang diperkecil
- **Versi** — label `v1.12` tampil di samping judul aplikasi; angka terakhir naik setiap ada perubahan rilis

## ▶️ Cara Menjalankan

Cukup buka `index.html` di Chrome, atau jalankan server lokal:

```bash
python3 -m http.server 8000
# lalu buka http://localhost:8000
```

## 🚀 Cara Upload ke GitHub

### Lewat web GitHub (paling mudah, tanpa install apa pun)

1. Buka [github.com](https://github.com) → login → klik **➕ New repository**
2. Nama repo misalnya `videdit-capcut-web`, pilih **Public**, klik **Create repository**
3. Di halaman repo, klik **uploading an existing file**
4. Seret (drag) file `index.html` dan `README.md` ke halaman upload → **Commit changes**

### Membuatnya bisa dibuka publik via GitHub Pages

1. Di repo, masuk **Settings → Pages**
2. Pada *Build and deployment → Source*, pilih **Deploy from a branch**
3. Branch: `main`, folder: `/ (root)` → **Save**
4. Tunggu ±1 menit, alamat `https://<username>.github.io/videdit-capcut-web/` siap dibuka di Chrome siapa pun 🎉

### Lewat terminal (alternatif)

```bash
git init
git add index.html README.md
git commit -m "VidEdit Web - editor video ala CapCut"
git branch -M main
git remote add origin https://github.com/<username>/videdit-capcut-web.git
git push -u origin main
```

## ⚠️ Catatan

- Ekspor direkam **real-time** dari pratinjau (MediaRecorder), jadi video 1 menit diekspor ±1 menit — jangan pindah tab selama ekspor.
- Format ekspor mengikuti dukungan Chrome: MP4 bila tersedia, selain itu WebM (bisa diputar di Chrome/VLC & di-upload ke YouTube/TikTok).
- File proyek `.json` hanya menyimpan metadata; file video hasil upload tidak tertanam di dalamnya.
- Gunakan **Chrome/Edge** untuk pengalaman terbaik (fitur `captureStream` & `MediaRecorder`).
