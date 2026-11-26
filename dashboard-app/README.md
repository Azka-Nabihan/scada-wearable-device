# SCaDA Command Center App (`dashboard-app/`)

Frontend modern (**Vite + React + TypeScript + Tailwind CSS v4**) dan aplikasi desktop native Windows (**Tauri v2 + Rust `serialport`**) untuk sistem pemantauan keselamatan SCaDA.

Spesifikasi visual & sistem warna terdokumentasi di [`../dashboard/DESIGN.md`](../dashboard/DESIGN.md).

---

## Prasyarat Pengembangan

- **Mode Web saja:** Node.js `v20+` (teruji pada `v22.12.0` / `npm 10.9.0`) + Chrome/Edge untuk Web Serial API.
- **Mode Desktop Tauri v2 (Windows):**
  - Rust toolchain (`rustup`, `rustc`, `cargo` target `x86_64-pc-windows-msvc`)
  - Visual Studio 2022 C++ Build Tools (MSVC)
  - Microsoft Edge WebView2 Runtime (bawaan Windows 10/11)

---

## Perintah Utama

```bash
# Instal dependensi frontend
npm install

# Jalankan web dev server (http://localhost:5173/)
npm run dev

# Cek tipe TypeScript, unit test Vitest, dan build statis Vite
npm run typecheck
npm test
npm run build

# Jalankan unit test backend Rust (serialport parser & auto-save CSV logger)
cd src-tauri && cargo test && cd ..

# Jalankan aplikasi desktop Tauri (mode dev)
npm run tauri:dev

# Bangun .exe standalone + installer MSI & NSIS (dengan driver WHQL tertanam)
npm run tauri:build
```

---

## Mode Pratinjau Demo (Tanpa Hardware ESP32)

Buka `http://localhost:5173/` dengan parameter query berikut saat menjalankan `npm run dev`:

| URL Query | Skenario |
| :--- | :--- |
| `?demo=kalibrasi` | Fase kalibrasi awal (`5/10` sampel) |
| `?demo=rest` | Kondisi aman (`ISTIRAHAT NORMAL`) |
| `?demo=strain` | Beban meningkat (`BEBAN AKTIF`, banner `WASPADA`) |
| `?demo=recovery` | Fase pemulihan (`PEMULIHAN`) |
| `?demo=sos` | Darurat `SOS` aktif + banner kaca merah-oranye |
| `?demo=lost` | Simulasi putus sinyal LoRa (`>= 15 detik`) |
| `?demo=multi` | 3 personel aktif simultan + riwayat 15 menit (`1m/5m/15m/30m`) |
| `?demo=multi-sos` | 3 personel dengan `SOS` lintas node pada `#2 Budi Santoso` |

---

## Arsitektur & Catatan Teknis

- **Single Source of Truth Model AI:** `vite.config.ts` memetakan alias `@shared-ml` ke `../dashboard` sehingga `src/lib/aiEngine.ts` mengimpor langsung `../dashboard/ml_engine.js` dan `../dashboard/model_weights.json`. Menjalankan ulang `python ml/train_fatigue_mlp.py` otomatis memperbarui aplikasi ini tanpa salinan bobot ganda.
- **Dual-Runtime Serial Transport:** `src/lib/serialTransport.ts` memilih `TauriSerialTransport` (`invoke` + event `scada://serial-line`) saat berjalan di Tauri dan `WebSerialTransport` saat berjalan di browser.
- **Auto-Save Log Desktop:** Saat berjalan di Tauri, setiap paket valid otomatis di-*append + flush* ke `%LOCALAPPDATA%\id.ac.ui.ft.scada.commandcenter\logs\scada_session_<timestamp>.csv`.
- **Installer Windows + Driver WHQL Otomatis:** `src-tauri/tauri.conf.json` mengemas paket driver resmi WHQL **CP210x** (`src-tauri/drivers/silabser/`) dan **CH340** (`src-tauri/drivers/ch341ser/`), lalu `src-tauri/nsis/installer-hooks.nsh` menjalankannya lewat `pnputil.exe /add-driver ... /install` pada `NSIS_HOOK_POSTINSTALL`.

### Lokasi Hasil Build (`npm run tauri:build`)
- Portable `.exe`: `src-tauri/target/release/scada-command-center.exe`
- Installer NSIS (termasuk auto-install driver CP210x & CH340): `src-tauri/target/release/bundle/nsis/SCaDA Command Center_2.0.0_x64-setup.exe`
- Installer MSI: `src-tauri/target/release/bundle/msi/SCaDA Command Center_2.0.0_x64_en-US.msi`
