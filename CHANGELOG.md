# Changelog

Seluruh perubahan penting pada proyek **SCaDA (Smart Cooling & Distress Alert)** dicatat pada dokumen ini berdasarkan riwayat commit di repositori.

---

## [2.0.0] — 2026-11-25 (`feat/tauri-desktop`)

### Aplikasi Desktop Native Windows (Tauri v2)
- Membungkus `dashboard-app/` menjadi aplikasi desktop native Windows (`scada-command-center.exe`, installer `.msi`, dan installer `-setup.exe`) melalui backend Rust di `dashboard-app/src-tauri/`.
- Menambahkan modul akses port USB serial native berbasis `serialport v4` (`src-tauri/src/serial.rs`) dengan deteksi otomatis chip ESP32 (`CP210x`, `CH340`, `FTDI`, `Espressif`).
- Menambahkan perilaku koneksi cerdas: *auto-connect* 115200 baud jika tepat 1 port ESP32 terdeteksi, serta `PortPickerDialog` jika 0 atau >1 port tersedia.
- Menambahkan *auto-save* CSV inkremental secara real-time ke `%LOCALAPPDATA%\id.ac.ui.ft.scada.commandcenter\logs\` (`src-tauri/src/logger.rs`) dan dialog *Save As* Windows native saat ekspor CSV.
- Menanamkan paket driver WHQL resmi **CP210x** (`silabser.inf`) dan **CH340** (`CH341SER.INF`) pada installer NSIS (`installerHooks` + `pnputil`) agar port ESP32 langsung siap pakai di laptop Windows tanpa setup driver manual.

---

## [1.2.0] — 2026-11-25 (`b6474fc`, `3d0bc5d`)

### Revamp Frontend Modern (`dashboard-app/`)
- Membangun antarmuka **Light Industrial Instrument** berbasis **Vite + React + TypeScript + Tailwind CSS v4** dengan desain terkunci di `dashboard/DESIGN.md` (`#F4F5F8`, `#FDFDFF`, `#B3FD00`, `#F42902`, font offline **Barlow** + **IBM Plex Mono**, dan *glassmorphism* terbatas hanya pada sticky header serta banner `SOS` aktif).
- Mengisolasi *transport layer* (`SerialTransport`) dan mempertahankan penggunaan ulang engine inferensi offline (`dashboard/ml_engine.js` & `dashboard/model_weights.json`) tanpa duplikasi bobot.
- Menambahkan 3 ikon SVG mini offline (`PulseIcon`, `OxygenDropletIcon`, `ThermometerIcon`) pada kartu sensor serta melokalkan label prediksi ke **Tren Kondisi Fisik** (`ISTIRAHAT NORMAL`, `BEBAN AKTIF`, `PEMULIHAN`).

### Pemantauan Multi-Personel & Sesi Operasi 30+ Menit
- Mempartisi state telemetri, *online baseline* 20 sampel, prediksi AI, dan *watchdog* radio per `nodeId` (`sessionEngine.ts`) sehingga banyak pekerja dapat dipantau bersamaan tanpa saling mencemari.
- Menambahkan `WorkerRosterStrip`, `WorkerFormDialog` (`<dialog>` native untuk tambah/edit/hapus personel di `localStorage`), agregator keselamatan lintas node di `SafetyBanner`, serta mode pratinjau `?demo=multi` dan `?demo=multi-sos`.
- Memperpanjang kapasitas riwayat hingga `1.800` titik/node (~45 menit @ 1,5 detik) dengan pemilih rentang grafik **`1m | 5m | 15m | 30m`**, buffer CSV sesi hingga `20.000` baris, serta filter tabel `Personel Ini / Semua` (`500` baris default + **Tampilkan Semua**).

### Firmware & Dokumentasi Setup
- Menambahkan jitter acak anti-tabrakan (`0–180 ms` normal, `0–80 ms` SOS) pada `vLoRaTask` di `firmware/scada_node/src/main.cpp` untuk mengurangi risiko tabrakan paket LoRa saat 2+ node beroperasi bersamaan.
- Memperbarui `README.md` dengan catatan wiring Base Station, pasangan sketsa TX-RX, syarat `localhost` untuk Web Serial API, dan troubleshooting singkat.

---

## [1.1.0] — 2026-11-23 (`475d0f1`, `b739a65`)

### AI Trajectory Offline & Firmware Modular
- Mengintegrasikan klasifikasi lintasan kelelahan Lapis 2 **MLP (`11 -> 32 -> 16 -> 3`)** secara 100% offline di `dashboard/` (`ml_engine.js`, `model_weights.js`, `train_fatigue_mlp.py`), dilatih pada dataset *Empatica E4* (Hongn et al., 2025).
- Menambahkan entry sketch Arduino IDE (`scada_node.ino`, `scada_base_station.ino`), driver sensor modular (`MAX30102`, `MCP9808`, IMU + *Perfusion Index Gatekeeper*), dan sinkronisasi radio LoRa 433 MHz.

---

## [1.0.0] — 2026-10-13 (`f8dfd65` – `3c36419`)

### Rilis Awal Sistem SCaDA
- Implementasi awal Wearable Node & Base Station ESP32 (kalkulasi **mPSI Moran**, **PASS FSM** NFPA 1982, buzzer/tombol SOS), logger CLI Python (`scripts/receiver.py`), serta Command Center web awal (`dashboard/`).
