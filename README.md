# SCaDA (Smart Cooling & Distress Alert)

**Sistem Wearable Pemantauan Beban Fisiologis & Keselamatan Pekerja Lingkungan Suhu Tinggi**  
*Kelompok 23 — Desain Proyek Teknik Komputer, Fakultas Teknik Universitas Indonesia (2026)*

---

## 1. Ringkasan Sistem

SCaDA adalah sistem pemantauan keselamatan berbasis *wearable IoT* untuk pekerja industri yang beroperasi di lingkungan bersuhu tinggi (pabrik manufaktur, peleburan logam, boiler, dsb.). Perangkat ini memantau tanda-tanda vital pekerja, mendeteksi risiko *heat strain* secara dini, dan mengaktifkan protokol alarm darurat otomatis maupun manual.

```mermaid
flowchart LR
    subgraph Wearable["Wearable Node (Transmitter)"]
        S1["MAX30102\n(HR & SpO2)"] --> MCU["ESP32 DevKit V1\n(mPSI + PASS FSM)"]
        S2["MCP9808\n(Skin Temp)"] --> MCU
        S3["IMU 6-DOF\n(Motion/Stillness)"] --> MCU
        BTN["Tombol SOS"] --> MCU
        MCU --> BUZZ["Buzzer Alarm"]
        MCU --> TX["LoRa Ra-02 433MHz"]
    end

    subgraph BaseStation["Base Station (Receiver)"]
        RX["LoRa Ra-02 433MHz"] --> B_MCU["ESP32 Receiver"]
        B_MCU --> USB["USB Serial JSON"]
    end

    subgraph UI["Monitoring & Lapis 2 AI (Posko)"]
        USB --> APP["SCaDA Desktop / Web App\n(dashboard-app: Tauri v2 + React + AI Offline)"]
        USB --> LEGACY["Web Dashboard Klasik\n(dashboard/: Zero-Build Offline)"]
        USB --> PY["Python Logger\n(scripts/receiver.py)"]
    end

    TX -.->|Jarak Jauh LoRa| RX
```

---

## 2. Fitur Utama

1. **Model Beban Fisiologis Valid (mPSI Moran et al., 1999)**:
   * Mengukur tingkat regangan panas fisiologis pada skala 0.0 – 10.0 menggunakan kombinasi Heart Rate ($HR$) dan Suhu Kulit mentah ($T_{sk}$ MCP9808, $33.0\text{–}38.5^\circ\text{C}$).
   * Deterministik, nol parameter personal yang rumit, dan tidak memerlukan estimasi suhu inti buatan.

2. **Perfusion Index (PI) Gatekeeper**:
   * Evaluasi kualitas sinyal optik fotopletismogram ($PI \ge 0.4\%$) sebelum data denyut nadi dihitung ke mPSI.
   * Mencegah *false alarm* akibat pergeseran sensor (*motion artifacts*).

3. **PASS FSM (Personal Alert Safety System)**:
   * Mendeteksi kondisi diam tanpa gerakan (*man-down / heat stroke collapse*) via IMU selama 30 detik.
   * Pre-alarm lokal (10 detik buzzer bertahap) memberi kesempatan pekerja untuk bergerak membatalkan alarm.
   * Full alarm SOS jika pekerja tidak merespons atau menekan tombol darurat fisik.

4. **Telemetri Nirkabel LoRa 433 MHz**:
   * Komunikasi jarak jauh tanpa ketergantungan Wi-Fi pabrik.
   * Paket data biner 8-byte terkompresi dengan verifikasi integritas XOR checksum dan jitter acak anti-tabrakan (`0–180 ms` normal, `0–80 ms` SOS) untuk operasi multi-node.

5. **Lapis 2 AI Offline — Tren Kondisi Fisik (`MLP 11 -> 32 -> 16 -> 3`)**:
   * Berjalan 100% *offline* di Dashboard (`dashboard/ml_engine.js`, digunakan bersama oleh `dashboard/` dan `dashboard-app/`) memakai *sliding window* 60 detik dan *online baseline* 20 sampel awal per personel tanpa membebani RAM ESP32.
   * Mengklasifikasikan tren kondisi fisik ke `ISTIRAHAT NORMAL` (`NORMAL_REST`), `BEBAN AKTIF` (`ACTIVE_STRAIN`), atau `PEMULIHAN` (`RECOVERY`) beserta persentase *confidence*.
   * Dilatih pada dataset nyata *Empatica E4* (Hongn et al., 2025; 36 subjek, 2.934 *window* bersih) dengan akurasi *5-fold subject-independent CV* `75.54% ± 5.15%`.

6. **Aplikasi Desktop Native (Tauri v2), Multi-Personel & Sesi 30+ Menit (`dashboard-app/`)**:
   * Memantau banyak pekerja secara simultan dengan isolasi buffer/AI per `node_id`, form pendaftaran/edit personel (`localStorage`), dan agregasi alarm `SOS` lintas personel.
   * Mendukung sesi operasi panjang (grafik `1m | 5m | 15m | 30m` hingga 1.800 titik/node, buffer CSV 20.000 baris, dan *auto-save* CSV real-time ke disk pada aplikasi desktop).
   * Installer Windows NSIS (`-setup.exe`) menyertakan driver WHQL resmi **CP210x** dan **CH340** yang terpasang otomatis via `pnputil`.

---

## 3. Spesifikasi Hardware & Pinout

* **Mikrokontroler**: ESP32 DevKit V1 (30-pin)
* **Sensor**:
  * MAX30102: Pulse Oximeter & Heart Rate (I2C `0x57`)
  * MCP9808: High-Accuracy Temperature $\pm 0.25^\circ\text{C}$ (I2C `0x18`)
  * LSM6DS3 / BMI160: 6-Axis Accelerometer & Gyroscope (I2C `0x6A` / `0x68`)
* **Radio**: Ai-Thinker Ra-02 LoRa SX1276 (433 MHz / SPI)
* **Aktuator & Input**: Piezo Buzzer (PWM) & Tombol SOS (Active LOW Pull-up)

### Tabel Wiring ESP32 Wearable Node (Transmitter)

| Komponen | Pin Modul | Pin ESP32 | Keterangan |
| :--- | :--- | :--- | :--- |
| **I2C Bus (Semua Sensor)** | SDA | **GPIO 21** | Jalur data bersama (MAX30102, MCP9808, IMU) |
| | SCL | **GPIO 22** | Jalur clock bersama |
| | VCC | **3V3** | Tegangan logika 3.3V |
| | GND | **GND** | Ground bersama |
| **LoRa Ra-02 (SPI)** | SCK | **GPIO 18** | SPI Clock |
| | MISO | **GPIO 19** | SPI Master In Slave Out |
| | MOSI | **GPIO 23** | SPI Master Out Slave In |
| | NSS (CS) | **GPIO 5** | SPI Chip Select |
| | RESET | **GPIO 14** | Module Reset |
| | DIO0 | **GPIO 2** | Packet Ready Interrupt |
| **Aktuator & Tombol** | Buzzer (+) | **GPIO 25** | Alarm PWM Tone |
| | Tombol SOS | **GPIO 27** | Internal PULLUP, trigger ke GND |

> **Wiring ESP32 Base Station (Receiver):** Menggunakan pin SPI LoRa Ra-02 yang identik (`SCK 18`, `MISO 19`, `MOSI 23`, `NSS 5`, `RESET 14`, `DIO0 2`, `VCC 3V3`, `GND`) tanpa sensor I2C, buzzer, maupun tombol SOS, lalu dihubungkan ke laptop melalui kabel USB data.

---

## 4. Struktur Repositori

```text
.
├── dashboard-app/                 # Command Center Utama (Vite + React + Tailwind v4 + Tauri v2)
│   ├── src/                       # Komponen UI multi-personel, grafik 1m-30m, transport serial
│   ├── src-tauri/                 # Backend Rust (serialport v4, auto-save CSV, installer NSIS)
│   │   ├── drivers/               # Paket driver WHQL resmi CP210x & CH340 untuk installer Windows
│   │   └── nsis/                  # Hook NSIS auto-install driver (pnputil)
│   └── README.md                  # Panduan developer & build Tauri
├── dashboard/                     # Dashboard Klasik (Zero-Build Offline) & Sumber Model AI
│   ├── DESIGN.md                  # Spesifikasi desain Light Industrial Instrument
│   ├── index.html                 # Halaman web monitoring klasik (file:///)
│   ├── style.css                  # Desain antarmuka klasik
│   ├── app.js                     # Engine Web Serial API klasik
│   ├── ml_engine.js               # Ekstraktor 11 fitur & forward pass MLP (dipakai bersama)
│   ├── model_weights.js           # Bobot MLP tersemat (offline / file:///)
│   └── model_weights.json         # Artefak bobot & benchmark JSON (dipakai bersama)
├── firmware/                      # Source code mikrokontroler ESP32
│   ├── scada_node/                # Kode Utama Transmitter (Wearable Node, modular)
│   │   ├── scada_node.ino         # Sketch entry Arduino IDE
│   │   ├── include/
│   │   │   ├── config.h           # Konfigurasi pinout, threshold, dan parameter LoRa
│   │   │   └── sensors.h          # Deklarasi driver sensor MAX30102, MCP9808, IMU
│   │   └── src/
│   │       ├── main.cpp           # Entry point (FreeRTOS, sensor, & LoRa TX + jitter)
│   │       ├── sensors.cpp        # Akuisisi sensor & PI Gatekeeper
│   │       ├── pass_fsm.cpp       # Modul FSM PASS (stillness, pre-alarm, SOS)
│   │       └── psi_calculator.cpp # Modul kalkulasi mPSI & level risiko
│   ├── scada_base_station/        # Kode Utama Receiver (Base Station Posko)
│   │   ├── scada_base_station.ino # Sketch entry Arduino IDE
│   │   └── src/
│   │       └── main.cpp           # LoRa RX -> validasi checksum -> JSON Serial
│   └── tests/                     # Sketsa uji modular Arduino IDE (.ino)
├── ml/                            # Pipeline training offline & catatan riset AI
│   ├── train_fatigue_mlp.py       # Preprocessing, 5-fold CV, & ekspor bobot MLP
│   ├── rencana_ai_dashboard.md    # Arsitektur hybrid 2-lapis & justifikasi ilmiah
│   ├── log_implementasi_ai.md     # Living document progres Tahap 1–5 & verifikasi
│   └── paper_zhao_2026_summary.md # Catatan verifikasi paper Zhao & Bergmann (2026)
├── scripts/                       # Utilitas tambahan
│   └── receiver.py                # Alternatif CLI logger terminal & CSV (PySerial)
├── CHANGELOG.md                   # Riwayat rilis proyek
├── PROPOSAL_SCADA.md              # Dokumen proposal proyek
└── README.md                      # Dokumentasi utama proyek
```

---

## 5. Panduan Memulai (Quickstart)

### A. Upload Firmware

1. Buka **Arduino IDE** (dengan paket board `esp32` by Espressif terpasang) atau **PlatformIO**, dan pastikan driver USB-to-Serial (**CP210x** atau **CH340**) sesuai board ESP32 sudah terpasang.
2. Pastikan library berikut terpasang:
   * `LoRa` by Sandeep Mistry
   * `SparkFun MAX3010x Pulse and Proximity Sensor Library`
   * `Adafruit MCP9808 Library`
   * `Adafruit LSM6DS` (atau library IMU terkait)
3. **Untuk Wearable Node (Transmitter)**:
   * Buka sketsa utama [`firmware/scada_node/scada_node.ino`](firmware/scada_node/scada_node.ino).
   * Pilih Board: **DOIT ESP32 DEVKIT V1**, lalu upload ke ESP32 Transmitter.
4. **Untuk Base Station (Receiver)**:
   * Buka sketsa utama [`firmware/scada_base_station/scada_base_station.ino`](firmware/scada_base_station/scada_base_station.ino).
   * Pilih Board: **DOIT ESP32 DEVKIT V1**, lalu upload ke ESP32 Receiver.
5. **Catatan Pasangan Uji Modular (Opsional)**:
   * Jika memakai sketsa uji di `firmware/tests/`, pasangkan [`05_multi_sensor_fusion.ino`](firmware/tests/05_multi_sensor_fusion/05_multi_sensor_fusion.ino) (TX) dengan [`06_radio_lora_rx.ino`](firmware/tests/06_radio_lora/06_radio_lora_rx/06_radio_lora_rx.ino) (RX).
   * **Jangan mencampur** sketsa utama (paket biner 8-byte $\rightarrow$ JSON) dengan sketsa `tests/` (paket teks polos). Dashboard mendukung kedua format selama TX dan RX sepasang.

---

### B. Menjalankan Monitoring

#### Opsi 1: Aplikasi Desktop Windows — Tauri v2 (Rekomendasi Posko)
Tanpa terminal dan tanpa browser; mendukung deteksi port ESP32 otomatis, *auto-save* CSV ke `%LOCALAPPDATA%\id.ac.ui.ft.scada.commandcenter\logs\`, serta instalasi driver WHQL **CP210x** & **CH340** otomatis lewat installer `-setup.exe`.

* **Untuk pengguna akhir (Windows):** Jalankan `SCaDA Command Center_2.0.0_x64-setup.exe` (klik *More info -> Run anyway* jika Windows SmartScreen muncul), colok ESP32 Base Station ke USB, lalu klik **Hubungkan USB LoRa**.
* **Untuk membangun dari source code** *(prasyarat: Node.js 22+, Rust/Cargo, MSVC Build Tools)*:
  ```bash
  cd dashboard-app
  npm install
  npm run tauri:dev      # Jalankan mode pengembangan desktop
  npm run tauri:build    # Bangun .exe standalone + installer MSI & NSIS
  ```
  Detail lengkap tersedia di [`dashboard-app/README.md`](dashboard-app/README.md).

#### Opsi 2: Web Dashboard Modern (`dashboard-app/`, Vite + React)
Mendukung multi-personel, input pekerja, dan grafik `1m | 5m | 15m | 30m` di **Google Chrome** atau **Microsoft Edge** (Web Serial API, `115200 baud`):
```bash
cd dashboard-app
npm install
npm run dev
```
1. Buka `http://localhost:5173/` di Chrome atau Edge.
2. Colok **ESP32 Base Station** ke USB (pastikan Serial Monitor Arduino IDE / `receiver.py` sudah ditutup), lalu klik **Hubungkan USB LoRa** dan pilih port serial ESP32 (`COMx` di Windows, `/dev/ttyUSB*` di Linux, `/dev/cu.usbserial-*` di macOS).
3. Untuk pratinjau UI tanpa perangkat terhubung, buka `?demo=kalibrasi`, `?demo=rest`, `?demo=strain`, `?demo=recovery`, `?demo=sos`, `?demo=lost`, `?demo=multi`, atau `?demo=multi-sos`.

#### Opsi 3: Web Dashboard Klasik (`dashboard/`, Tanpa Node.js)
Cadangan ringan tanpa build step untuk Chrome/Edge:
```bash
cd dashboard
python -m http.server 8000
```
Lalu buka `http://localhost:8000` (atau `?demo=kalibrasi|rest|strain|recovery`).

#### Opsi 4: Python Serial Logger (Pengujian Lapangan)
Untuk mencatat sinyal LoRa (RSSI, SNR, packet loss) langsung ke file CSV:
```bash
# Pastikan pyserial terpasang
pip install pyserial

# Jalankan logger (otomatis mendeteksi port serial)
python scripts/receiver.py
```

### C. Melatih Ulang Model AI Offline (Opsional)
1. Pastikan dataset *Empatica E4* (Hongn et al., 2025; Zenodo `13993658`) terekstrak di `ml/data/zenodo_13993658/extracted/Wearable_Dataset/` *(diabaikan oleh `.gitignore`)*.
2. Jalankan pipeline training untuk memperbarui `dashboard/model_weights.json` dan `dashboard/model_weights.js`:
```bash
python ml/train_fatigue_mlp.py
```

### D. Troubleshooting Singkat
* **Port serial tidak muncul di popup browser:** Pastikan menggunakan kabel USB data (bukan kabel *charge-only*) dan driver **CP210x / CH340** sudah terpasang (cek Device Manager di Windows atau `ls /dev/tty*` di Linux/macOS).
* **Error `Failed to open serial port`:** Port sedang dipakai aplikasi lain. Tutup Serial Monitor Arduino IDE, terminal VS Code, atau `scripts/receiver.py`, lalu hubungkan ulang.
* **Web Serial tidak didukung atau diblokir:** Pastikan menggunakan Chrome/Edge dan mengakses dashboard lewat `http://localhost:8000`, bukan `file:///`.
* **Terhubung tetapi status tetap `MENUNGGU...`:** Buka Serial Monitor Arduino IDE pada Base Station (`115200 baud`) lalu tekan tombol EN/Reset ESP32. Pastikan muncul `{"status":"ready","role":"base_station","freq":"433MHz"}` (bukan `LoRa Init Failed`). Jika gagal inisialisasi, cek ulang kabel SPI dan suplai `3V3`; pastikan juga antena terpasang dan pasangan firmware TX-RX sesuai. Tutup kembali Serial Monitor sebelum menghubungkan dashboard.

---

## 6. Referensi

* **Model Beban Fisiologis (Lapis 1):** Moran, D. S., et al. (1998/1999). *A physiological strain index to evaluate heat stress*. Am J Physiol, 275(1)/276(1), R129–R134.
* **Dataset & Fitur Wearable (Lapis 2):** Hongn, A., et al. (2025). *Wearable Physiological Signals under Acute Stress and Exercise Conditions*. Scientific Data, 12, 520.
* **Resampling 1 Hz & Sliding Window 60s:** Lange, L., et al. (2024). *Generating Synthetic Health Sensor Data for Privacy-Preserving Wearable Stress Detection*. Sensors, 24(10), 3052.
* **Arsitektur Hybrid Physics + ML:** Zhao, Y., & Bergmann, J. H. M. (2026). *A physics-guided hybrid model for core body temperature estimation*. Expert Systems with Applications, 329, 133001.
* **Validasi Lead Time Tren HR:** Ullah, S. S., & Khan, A. (2026). *Enhancing Construction Worker Safety in Extreme Heat*. arXiv:2604.19559v1.
