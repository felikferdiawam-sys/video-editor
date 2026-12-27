# 🎚️ Video Sound Editor

Editor suara untuk video, berjalan **100% di browser** (Chrome). Tidak ada upload ke server — semua proses (ekstrak audio, efek suara, mix, export) dilakukan lokal di perangkat Anda.

Cocok untuk menambahkan efek suara (hujan, angin, burung, ombak, guntur, api, jangkrik, kerumunan) ke video tanpa software editing berat seperti Premiere / Audacity.

## ✨ Fitur

- **Ekstrak audio dari video** (via FFmpeg.wasm) — mendukung MP4, MKV, WebM, dll.
- **Efek suara prosedural** — dibuat otomatis di browser: Hujan 🌧️, Angin 🌬️, Burung 🐦, Ombak 🌊, Guntur ⛈️, Api 🔥, Jangkrik 🦗, Kerumunan 👥
- **Upload efek sendiri** — mp3/wav jadi track baru.
- **Multi-track timeline** — setiap track punya: mulai/panjang (s), volume, pan L/R, fade in/out, EQ 3-band (Low/Mid/High), Reverb, Speed, Pitch.
- **Mute / Solo / Split** di playhead — split memotong satu track jadi dua, hapus bagian yang tidak diinginkan untuk memotong audio.
- **Master controls** — Master volume, EQ 3-band, dan **Noise Reduction** (high-pass 120 Hz + gate).
- **Export**:
  - WAV (PCM 16-bit, lossless)
  - MP3 (128 / 192 / 256 / 320 kbps)
  - **Video MP4** — audio hasil edit dimasukkan kembali ke video (video stream di-copy, tanpa re-encode gambar)

## 🚀 Cara pakai

### Online (GitHub Pages)
Buka link GitHub Pages dari repo ini (lihat bagian "Deploy" di bawah).

### Lokal
Cukup buka `index.html` langsung di Chrome, atau jalankan server statis:

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

> ⚠️ **Jangan buka `index.html` langsung (double-click / file://).** Browser memblokir Web Worker dari origin `null` sehingga FFmpeg gagal dimuat. Buka lewat server lokal (langkah di bawah) atau lewat GitHub Pages.
>
> ✅ **Tidak perlu internet lagi** — semua file FFmpeg (termasuk `ffmpeg-core.wasm` ±32 MB) sudah disimpan lokal di folder `vendor/`. Aplikasi berjalan 100% offline.

### Langkah editing
1. Pilih file video → **Muat & Ekstrak Audio** (tunggu progress sampai "Audio diekstrak").
2. Tambah efek dari tombol **Tambah Efek Suara**, atau **Upload efek sendiri** (mp3/wav).
3. Atur tiap track (mute/solo/split, volume, pan, fade, EQ, reverb, speed, pitch).
4. Atur **Master** (volume, EQ, Noise Reduction).
5. Klik timeline untuk seek, **Play** untuk preview (video diputar dibisukan agar sinkron).
6. **Export WAV / MP3 / Video MP4**.

## 📦 Deploy ke GitHub Pages (agar dapat link)

```bash
# 1. Inisialisasi git di folder ini
git init
git add .
git commit -m "Video Sound Editor"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```

Lalu di GitHub:
1. Buka repo → **Settings** → **Pages**.
2. Source: **Deploy from a branch**, pilih branch **main**, folder **/ (root)** → **Save**.
3. Tunggu 1–2 menit, aplikasi tersedia di:
   `https://<username>.github.io/<repo>/`

File `.nojekyll` sudah disertakan agar GitHub Pages tidak memproses file dengan Jekyll.

## 🗂️ Struktur file

```
index.html   — tampilan (UI)
styles.css   — gaya (dark theme)
app.js       — logika: Web Audio API, FFmpeg, efek prosedural, timeline, export
vendor/      — FFmpeg.wasm lengkap (ffmpeg-core.js/.wasm, ffmpeg & util ESM) — 100% offline
README.md    — file ini
.nojekyll    — matikan Jekyll di GitHub Pages
push-to-github.sh — skrip bantu push ke GitHub lewat git
```

> Catatan ukuran repo: `vendor/core/ffmpeg-core.wasm` ±32 MB (masih jauh di bawah batas GitHub 100 MB/file). Upload pertama akan terasa agak lama — itu normal.

## 🔒 Privasi
Semua pemrosesan dilakukan di browser Anda. Tidak ada video/audio yang dikirim ke server mana pun.

## ⚠️ Catatan
- Export **Video MP4** menggunakan `-c:v copy`, jadi codec video tidak diubah — hasil cepat & kualitas video identik aslinya.
- Efek suara bersifat sintetis/prosedural (bukan rekaman asli). Untuk hasil lebih realistis, gunakan fitur **Upload efek sendiri** dengan file audio asli.
- Browser yang didukung: Chrome/Edge/Firefox modern (perlu Web Audio API + `AudioContext`).
