# 🎬 VidEdit Web — Editor Video seperti CapCut (di Browser)

Editor video berbasis web yang berjalan langsung di **Chrome** — tanpa install, tanpa server.
Semua file diproses lokal di browser, jadi video kamu tidak di-upload ke mana pun.

## ✨ Fitur

- 📹 **Timeline ala CapCut** — track Video, Teks, dan Audio dengan playhead merah
- ✂️ **Potong (split)** klip tepat di posisi playhead — tombol ✂ Potong / `Ctrl+B`
- 🧊 **Freeze frame** — bekukan frame saat playhead selama 2 detik (tombol Freeze / `F`)
- ↔️ **Geser bebas antar-track** — hasil Potong, Duplikat, dan Freeze bisa diseret kiri-kanan untuk mengubah urutan, atau diseret **ke bawah** ke track *Video Bawah* sebagai overlay/PiP di atas video utama (seret balik ke atas untuk kembali ke Video Utama)
- 🎚️ **Trim** dengan menyeret ujung kiri/kanan klip, atau lewat panel Properti
- ⧉ **Duplikat** & 🗑 **Hapus** klip, ↩ **Undo / Redo** (`Ctrl+Z`)
- 🔤 **Teks overlay** — judul, subtitle, label, neon; atur isi, warna, latar, font, ukuran, tebal/miring/garis bawah, perataan
- 😀 **Stiker emoji** dan stiker gambar (PNG transparan)
- 🎵 **Musik latar** — upload MP3/WAV, dengarkan pratinjau, atur volume per klip
- 🎚️ **Menu Audio & Pitch** — kecepatan presisi 0.25×–4×, pitch −12 sampai +12 semitone (preset Deep/Rendah/Normal/Tinggi/Chipmunk), fade audio masuk/keluar, mute, dan reset audio
- 🔊 **Efek suara bawaan** — Hujan, Air Mengalir, Guntur, Petir, Kicau Burung, Katak, Angin, Ombak, Api Unggun, Lonceng, Whoosh, Gelembung. Dibuat langsung di browser (WebAudio), ditaruh di track Efek pada posisi playhead, bebas digeser/trim/diatur pitch-nya
- 🎨 **Filter** — Vivid, Hangat, Sejuk, Terang, Hitam Putih, Vintage, Dramatis
- ⏩ **Kecepatan** 0.25×–4×, **volume**, **fade masuk/keluar**
- 🔄 **Posisi, skala, rotasi, balik horizontal, opasitas** untuk setiap klip
- 📐 **Rasio aspek** 16:9 (YouTube), 9:16 (TikTok/Reels), 1:1, 4:5 (Instagram)
- ⏯️ **Pratinjau real-time** di canvas — tombol **▶ Putar / ❚❚ Jeda** dan **⏹ Stop** (berhenti & kembali ke awal) di bawah pratinjau, progress bar yang bisa digeser, plus scrub timeline
- ⬆ **Ekspor video** (WebM/MP4 bila didukung Chrome) langsung terunduh
- 💾 **Simpan / buka proyek** sebagai file `.json` (metadata)

Pintasan: `Space` putar/jeda • `←` `→` geser 1 detik (Shift = 5 detik) • `Ctrl+D` duplikat • `Delete` hapus

## 📱 Responsif & Ramah Sentuhan

- **Desktop lebar** — layout penuh 4 kolom (menu • panel • pratinjau • properti)
- **Tablet (≤900px)** — panel menu pindah ke bawah pratinjau, properti jadi drawer geser dari kanan (tombol **🎚️ Properti** / **✕**)
- **HP (≤600px)** — sidebar jadi bar navigasi atas ala CapCut mobile, topbar ringkas (label tombol disembunyikan), grid media 3 kolom
- Tombol-tombol diperbesar (≥38px) dan klip timeline bisa diseret dengan sentuhan (`touch-action: none`) tanpa halaman ikut bergeser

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
