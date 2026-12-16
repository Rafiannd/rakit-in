# Rakit.in — Simulator Elektronika & Mikrokontroler Interaktif

Rakit.in adalah simulator rangkaian elektronika interaktif berbasis Next.js dengan breadboard virtual, solver rangkaian (MNA), Tutor AI Sokratik (CBM Offline + Gemini Failover), serta Code Editor Arduino Uno R3 & ESP32.

## Menjalankan Proyek Secara Lokal (Tim)

1. **Clone & install dependensi:**
   ```bash
   git clone https://github.com/Rafiannd/rakit-in.git
   cd rakit-in
   npm install
   ```

2. **Konfigurasi Environment Variables (`.env`):**
   - Salin file template `.env.example` menjadi `.env`:
     ```bash
     cp .env.example .env
     ```
     *(Di Windows PowerShell: `Copy-Item .env.example .env`)*
   - Isi variabel `GEMINI_API_KEYS` di dalam `.env` dengan daftar API key Gemini yang dibagikan secara privat oleh tim (dipisahkan koma tanpa spasi):
     ```env
     GEMINI_API_KEYS=key_1,key_2,key_3
     GEMINI_MODEL=gemini-3.5-flash-lite
     ```
   - **Penting:** Jangan pernah meng-commit atau mem-push file `.env` ke GitHub. File `.env` sudah otomatis diabaikan oleh `.gitignore`.
   - Tanpa `GEMINI_API_KEYS`, aplikasi tetap berjalan 100% menggunakan **Lapis 1 CBM Offline** untuk Tutor AI.

3. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Buka [http://localhost:3000](http://localhost:3000) di browser.

4. **Menjalankan Pengujian:**
   ```bash
   npm test
   npm run lint
   ```

## Deploy Online (Vercel / Hosting Next.js)

Karena endpoint API (`/api/chat` dan `/api/ai-guide`) berjalan di sisi server Next.js, gunakan platform yang mendukung runtime Next.js (seperti **Vercel**, **Netlify**, **Railway**, atau **Render** — jangan menggunakan GitHub Pages statis).

Langkah deploy di **Vercel**:
1. Hubungkan repository GitHub `Rafiannd/rakit-in` ke project baru di [Vercel](https://vercel.com/new).
2. Masuk ke **Project Settings → Environment Variables**, lalu tambahkan:
   - `GEMINI_API_KEYS` = *(daftar API key Gemini dipisah koma tanpa spasi)*
   - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
3. Klik **Deploy** (atau **Redeploy** jika project sudah ada).
4. Semua API key tersimpan aman di server Vercel tanpa pernah masuk ke GitHub atau terekspos di browser pengguna.
