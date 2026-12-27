# 🎚️ Video Sound Editor

Editor suara untuk video, berjalan **100% di browser** (Chrome). Tidak ada upload ke server — semua proses (ekstrak audio, efek suara, mix, export) dilakukan lokal di perangkat Anda.

Cocok untuk menambahkan efek suara (hujan, angin, burung, ombak, guntur, api, jangkrik, kerumunan) ke video tanpa software editing berat seperti Premiere / Audacity.

## ✨ Fitur

- **Ekstrak audio dari video** (via FFmpeg.wasm) — mendukung MP4, MKV, WebM, dll.
- **Layout ala CapCut** — menu ikon di sisi kiri (🎬 Video / 🎵 Audio / ⬇️ Export) membuka panel kanan yang relevan: **Edit Video** (kecepatan, crop, freeze, repeat, warna, partikel), **Audio** (tambah efek suara + Master EQ), **Export** (bitrate, WAV/MP3/MP4). Area tengah = stage preview + timeline. Klip video menampilkan **thumbnail filmstrip**, track audio menampilkan **waveform** (cyan = original, ungu = efek).
- **Efek suara prosedural** — dibuat otomatis di browser: Hujan 🌧️, Angin 🌬️, Burung 🐦, Ombak 🌊, Guntur ⛈️, Api 🔥
- **Upload efek sendiri** — mp3/wav jadi track baru.
- **🎬 Video — Mode CapCut** (lane di atas timeline) — video tampil sebagai **klip di lane** dan bisa diedit seperti editor video sungguhan:
  - **✂ Potong di playhead** — potong klip jadi per-bagian (split); hasil potongan otomatis terpilih.
  - **⬇ Sisipkan di bawah / ⬆ Sisipkan ke atas** — salin klip terpilih ke lane **Bawah** (video tampak hanya jika tidak tertutup lane Utama, ala track video di CapCut) atau sebaliknya.
  - **Drag & drop** — seret badan klip untuk memindahkan (bisa langsung pindah antar lane); seret **tepi kiri/kanan** untuk memangkas atau **memperpanjang** durasi klip (dibatasi panjang source & klip tetangga).
  - **🗑 Hapus** — hapus klip terpilih; posisi tanpa klip tampil hitam (audio tetap jalan).
  - Klip tidak bisa tumpang tindih dalam satu lane (otomatis menepi menjauh). Lanes berbagi sumbu waktu dengan audio (1:1); **freeze & repeat disisipkan di sumbu akhir** (berlaku setelah komposit). Export MP4 menyusun komposit via `trim`+`overlay` (top-wins) sebelum retime/crop/freeze/overlay partikel.
- **✂️ Potong (Crop)** — di menu Edit Video: toggle crop + slider Kiri/Kanan/Atas/Bawah (0–45% per sisi), preset aspek **Bebas / 16:9 / 9:16 / 1:1 / 4:5** (terpusat otomatis), pratinjau live (video & efek ikut zoom), export mem-*burn-in* crop + scale kembali ke resolusi asli. **Drag & drop**: tombol **✥ Atur langsung di preview** menampilkan kotak crop interaktif di atas video — seret tepi/sudut/sisi untuk mempersempit, seret isi kotak untuk memindahkan; slider tetap sinkron.
- **❄️ Freeze Frame** — tahan frame video di titik tertentu (tombol "📍 Ke playhead" atau isi manual "Pada (detik)") selama N detik (0.5–10 s). **Freeze hanya memengaruhi video** — audio hasil edit tetap berjalan normal tanpa jeda/hening. **Drag & drop di ruler**: geser blok ❄️ untuk memindahkan titik freeze; pegang tepi kanan blok untuk mengubah durasi. Export MP4 menyisipkan bingkai diam via `trim`+`loop`+`concat` (total durasi video bertambah N detik).
- **🔁 Repeat Segmen** — pilih segmen `Dari–Sampai (s)` lalu ulangi sebanyak **×N (total, maks 6)** di video (audio hasil edit tidak diulang). **Drag & drop di ruler**: geser blok 🔁×N untuk memindahkan segmen, pegang tepi kanan/kiri untuk mengubah batas; salinan repeat ditandai blok bergaris putus-putus. Berlaku di preview dan **Export Video MP4** (segmen disisipkan berturut-turut via `trim`+`concat`).
- **Preview = Hasil Edit** — kotak preview bukan lagi file asli: video di-retime sesuai kecepatan efektif dan suara yang terdengar adalah mix semua track (efek, EQ, fade, reverb…). Kontrol video asli dihapus, mute terkunci, ada badge "Preview Hasil Edit" dan indikator jika video berakhir lebih dulu dari audio.
- **🎞️ Menu Edit Video** (di atas track Audio Video) — Kecepatan Video (0.25×–4× + reset + label efektif) ditambah efek visual yang ikut ke preview & export MP4:
  - **Warna/Gambar:** Kecerahan, Kontras, Saturasi, Hitam-Putih, Sepia, Vignette.
  - **Efek cahaya & partikel (canvas):** ☀️ Sinar Matahari (god rays), 💡 Lampu Cahaya (glow orbs), ❄️ Salju, 🌧️ Hujan — dipreview real-time lalu di-render jadi PNG overlay 10fps dan dibakar ke video saat export (tanpa perlu file eksternal).
- **Kecepatan Video** — slider khusus di kartu Edit Video (0.25×–4×, tombol reset) yang mengatur kecepatan **video saja** (preview & export MP4), dikalikan di atas kecepatan track Audio Video. Contoh: audio sudah 0.90× tapi video masih terlalu cepat → set video 0.85×, tampil "Efektif untuk video: 0.77×". Export otomatis re-encode `setpts`.
- **Sync kecepatan video ↔ audio** — ubah **Speed** pada track "Audio Video", maka video (preview dan hasil export MP4) ikut menyesuaikan; panjang clip otomatis di-skala agar seluruh konten audio tetap dipakai. Teks/subtitle di video tetap sinkron dengan suara. Bisa dimatikan lewat checkbox **🎬 Video ikut kecepatan audio**.
- **Multi-track timeline** — setiap track punya: mulai/panjang (s), volume, pan L/R, fade in/out, EQ 3-band (Low/Mid/High), Reverb, Speed (0.25×–4×), Pitch.
- **Mute / Solo / Split** di playhead — split memotong satu track jadi dua, hapus bagian yang tidak diinginkan untuk memotong audio.
- **Master controls** — Master volume, EQ 3-band, dan **Noise Reduction** (high-pass 120 Hz + gate).
- **Export**:
  - WAV (PCM 16-bit, lossless)
  - MP3 (128 / 192 / 256 / 320 kbps)
  - **Video MP4** — audio hasil edit dimasukkan kembali ke video. Sumber MP4/H.264 memakai `-c:v copy` (tanpa re-encode gambar); sumber non-MP4 (mis. WebM) otomatis di-re-encode ke H.264.

## 🚀 Cara pakai

### Online (GitHub Pages)
Buka link GitHub Pages dari repo ini (lihat bagian "Deploy" di bawah).

### Lokal
Cukup buka `index.html` langsung di Chrome, atau jalankan server statis:

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

> ⚠️ **Jangan buka `index.html` langsung (double-click / file://).** Browser memblokir Web Worker sehingga FFmpeg gagal dimuat. Buka lewat server lokal atau GitHub Pages.
>
> ℹ️ **Koneksi internet dibutuhkan sekali** untuk mengunduh `ffmpeg-core.wasm` (~32 MB) dari CDN (unpkg.com) — sekali saja, lalu ter-cache browser. Worker FFmpeg tetap dimuat dari folder `vendor/` lokal (itu yang memperbaiki error cross-origin). File WASM **tidak dimasukkan ke repo** karena melebihi batas upload web GitHub (25 MB).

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
vendor/      — FFmpeg lokal (worker + core .js). WASM TIDAK disertakan (diunduh CDN saat runtime; lihat di bawah)
README.md    — file ini
.nojekyll    — matikan Jekyll di GitHub Pages
push-to-github.sh — skrip bantu push ke GitHub lewat git
```

> **Full-offline (opsional, butuh git):** `ffmpeg-core.wasm` sengaja tidak ada di repo (batas upload web GitHub 25 MB). Jika ingin 100% offline, download `https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/ffmpeg-core.wasm` ke `vendor/core/ffmpeg-core.wasm`, hapus baris `vendor/core/ffmpeg-core.wasm` dari `.gitignore`, lalu **push via git** (`bash push-to-github.sh <user> <repo>`). Aplikasi otomatis mendeteksi keberadaan file lokal dan memakainya.

## 🔒 Privasi
Semua pemrosesan dilakukan di browser Anda. Tidak ada video/audio yang dikirim ke server mana pun.

## ⚠️ Catatan
- Export **Video MP4** dari sumber MP4/H.264 menggunakan `-c:v copy` (hasil cepat & kualitas identik aslinya). Sumber WebM/VP9 otomatis di-re-encode ke H.264 karena codec itu tidak bisa dimasukkan apa adanya ke kontainer MP4.
- Efek suara bersifat sintetis/prosedural (bukan rekaman asli). Untuk hasil lebih realistis, gunakan fitur **Upload efek sendiri** dengan file audio asli.
- Browser yang didukung: Chrome/Edge/Firefox modern (perlu Web Audio API + `AudioContext`).
