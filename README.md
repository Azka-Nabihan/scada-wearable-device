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
        USB --> DASH["Web Dashboard\n(Web Serial API + Offline AI MLP)"]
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
   * Paket data biner terkompresi dengan verifikasi integritas XOR checksum.

5. **Lapis 2 AI Offline — Fatigue Trajectory Classifier (`MLP 11 -> 32 -> 16 -> 3`)**:
   * Berjalan 100% *offline* di Web Dashboard (`dashboard/ml_engine.js`) menggunakan *sliding window* 60 detik dan *online baseline* 20 sampel awal tanpa membebani RAM mikrokontroler ESP32.
   * Mengklasifikasikan lintasan kondisi fisik ke `NORMAL_REST`, `ACTIVE_STRAIN`, atau `RECOVERY` beserta persentase *confidence* pada kartu Beban Fisiologis.
   * Dilatih pada dataset nyata *Empatica E4* (Hongn et al., 2025; 36 subjek, 2.934 *window* bersih) dengan akurasi *5-fold subject-independent CV* `75.54% ± 5.15%`.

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

---

## 4. Struktur Repositori

```text
.
├── dashboard/                     # Kode Utama Dashboard (Web Monitoring + Offline AI)
│   ├── index.html                 # Halaman web monitoring
│   ├── style.css                  # Desain antarmuka
│   ├── app.js                     # Engine Web Serial API, Canvas chart & audio alarm
│   ├── ml_engine.js               # Ekstraktor 11 fitur & forward pass MLP (pure JS)
│   ├── model_weights.js           # Bobot MLP tersemat (offline / file:///)
│   └── model_weights.json         # Artefak bobot & benchmark JSON
├── firmware/                      # Source code mikrokontroler ESP32
│   ├── scada_node/                # Kode Utama Transmitter (Wearable Node, modular)
│   │   ├── scada_node.ino         # Sketch entry Arduino IDE
│   │   ├── include/
│   │   │   ├── config.h           # Konfigurasi pinout, threshold, dan parameter LoRa
│   │   │   └── sensors.h          # Deklarasi driver sensor MAX30102, MCP9808, IMU
│   │   └── src/
│   │       ├── main.cpp           # Entry point (FreeRTOS, sensor, & LoRa TX)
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
│   ├── log_implementasi_ai.md     # Living document progres Tahap 1–4 & verifikasi
│   └── paper_zhao_2026_summary.md # Catatan verifikasi paper Zhao & Bergmann (2026)
├── scripts/                       # Utilitas tambahan
│   └── receiver.py                # Alternatif CLI logger terminal & CSV (PySerial)
├── PROPOSAL_SCADA.md              # Dokumen proposal proyek
└── README.md                      # Dokumentasi utama proyek
```

---

## 5. Panduan Memulai (Quickstart)

### A. Upload Firmware

1. Buka Arduino IDE atau PlatformIO.
2. Pastikan library berikut terpasang:
   * `LoRa` by Sandeep Mistry
   * `SparkFun MAX3010x Pulse and Proximity Sensor Library`
   * `Adafruit MCP9808 Library`
   * `Adafruit LSM6DS` (atau library IMU terkait)
3. **Untuk Wearable Node**:
   * Buka sketsa utama [`firmware/scada_node/scada_node.ino`](firmware/scada_node/scada_node.ino) (atau [`firmware/tests/05_multi_sensor_fusion/05_multi_sensor_fusion.ino`](firmware/tests/05_multi_sensor_fusion/05_multi_sensor_fusion.ino) untuk uji modular).
   * Pilih Board: **DOIT ESP32 DEVKIT V1**.
   * Upload ke ESP32 Transmitter.
4. **Untuk Base Station (Receiver)**:
   * Buka [`firmware/scada_base_station/scada_base_station.ino`](firmware/scada_base_station/scada_base_station.ino) (atau [`firmware/tests/06_radio_lora/06_radio_lora_rx/06_radio_lora_rx.ino`](firmware/tests/06_radio_lora/06_radio_lora_rx/06_radio_lora_rx.ino) untuk uji radio).
   * Upload ke ESP32 Receiver.

---

### B. Menjalankan Monitoring

#### Opsi 1: Web Dashboard (Rekomendasi)
1. Buka file `dashboard/index.html` langsung di Google Chrome atau Microsoft Edge (berjalan 100% *offline* termasuk via `file:///`).
2. Klik tombol **Connect Receiver** di pojok kanan atas lalu pilih port COM ESP32 Base Station.
3. Data telemetri, grafik detak jantung, suhu, mPSI, status alarm, serta badge **AI Trajectory** (`KALIBRASI` $\rightarrow$ `NORMAL REST` / `ACTIVE STRAIN` / `RECOVERY` setelah 10 sampel awal) tampil secara *real-time*.
4. Untuk pratinjau UI tanpa perangkat terhubung, buka `dashboard/index.html?demo=kalibrasi` (opsi lain: `rest`, `strain`, `recovery`).

#### Opsi 2: Python Serial Logger (Pengujian Lapangan)
Untuk mencatat sinyal LoRa (RSSI, SNR, packet loss) langsung ke file CSV:
```bash
# Pastikan pyserial terpasang
pip install pyserial

# Jalankan logger (otomatis mendeteksi port COM)
python scripts/receiver.py
```

### C. Melatih Ulang Model AI Offline (Opsional)
1. Pastikan dataset *Empatica E4* (Hongn et al., 2025; Zenodo `13993658`) terekstrak di `ml/data/zenodo_13993658/extracted/Wearable_Dataset/` *(diabaikan oleh `.gitignore`)*.
2. Jalankan pipeline training untuk memperbarui `dashboard/model_weights.json` dan `dashboard/model_weights.js`:
```bash
python ml/train_fatigue_mlp.py
```

---

## 6. Referensi

* **Model Beban Fisiologis (Lapis 1):** Moran, D. S., et al. (1998/1999). *A physiological strain index to evaluate heat stress*. Am J Physiol, 275(1)/276(1), R129–R134.
* **Dataset & Fitur Wearable (Lapis 2):** Hongn, A., et al. (2025). *Wearable Physiological Signals under Acute Stress and Exercise Conditions*. Scientific Data, 12, 520.
* **Resampling 1 Hz & Sliding Window 60s:** Lange, L., et al. (2024). *Generating Synthetic Health Sensor Data for Privacy-Preserving Wearable Stress Detection*. Sensors, 24(10), 3052.
* **Arsitektur Hybrid Physics + ML:** Zhao, Y., & Bergmann, J. H. M. (2026). *A physics-guided hybrid model for core body temperature estimation*. Expert Systems with Applications, 329, 133001.
* **Validasi Lead Time Tren HR:** Ullah, S. S., & Khan, A. (2026). *Enhancing Construction Worker Safety in Extreme Heat*. arXiv:2604.19559v1.
