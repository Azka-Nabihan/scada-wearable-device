# Rencana Implementasi AI (Jalur A): Multi-Variable Fatigue Trajectory Classifier di Dashboard

Dokumen ini merinci rencana teknis penerapan **Lapis 2 AI (*Early Warning*)** berbasis **Neural Network (MLP)** yang berjalan 100% *offline* di Web Dashboard (`dashboard/`), dilatih menggunakan dataset fisiologis manusia nyata (*Empatica E4*), tanpa membebani RAM maupun stabilitas firmware mikrokontroler ESP32 (`scada_node` & `scada_base_station`).

Seluruh landasan teori, parameter *windowing*, dan justifikasi teknis dalam dokumen ini disusun berdasarkan pembacaan langsung terhadap **5 paper terverifikasi** di `ml/papers/` serta hasil eksperimen empiris di [ml/log_implementasi_ai.md](file:///c:/Grimoire/Despro/ml/log_implementasi_ai.md).

---

## 1. Arsitektur Sistem (Hybrid 2-Lapis)

```mermaid
flowchart LR
    subgraph Edge["ESP32 Wearable & Base Station (Tetap Deterministik)"]
        NODE["scada_node\n(PSI Moran + PI Gatekeeper + PASS FSM)"] -->|"LoRa 433 MHz"| BASE["scada_base_station\n(USB Serial JSON)"]
    end

    subgraph Dash["Web Command Center (dashboard/)"]
        BASE -->|"Stream 1.5s"| HIST["STATE.history\n(Sliding Window 60s + Online Baseline)"]
        HIST -->|"Ekstraksi 11 Fitur"| MLP["MLP Forward Pass (JS)\n11 -> 32 -> 16 -> 3"]
        WEIGHTS["model_weights.js\n(Trained on Hongn et al. 2025)"] --> MLP
        MLP --> UI["Badge AI Trajectory\n& Confidence %"]
    end
```

- **Lapis 1 (Penentu Keselamatan Utama — Tetap di ESP32):** Rumus baku **PSI (*Physiological Strain Index*, Moran et al., 1998)** skala `0–10` (diadaptasi ke suhu kulit pada `psi_calculator.cpp`), ambang **SpO₂ (< 90%)**, **PI Gatekeeper** ($PI \ge 0.4\%$), dan **PASS FSM** tetap menjadi penentu alarm darurat yang deterministik dan transparan.
- **Lapis 2 (AI Prediktif — di Dashboard):** Model *Multilayer Perceptron* (MLP) menganalisis pola lintasan (*trajectory*) dari 60 detik data terakhir (`HR`, `TEMP`, `PSI`, dan perubahan relatif terhadap *baseline* awal pemakai) untuk mendeteksi fase beban fisik dan pemulihan sejak dini.
- **Justifikasi Arsitektur Hybrid 2-Lapis:**
  - **Zhao & Bergmann (2026)** membuktikan bahwa memisahkan peran model fisiologis deterministik dan modul pembelajaran mesin (*decoupled hybrid*) secara konsisten mengungguli model *physics-only* maupun *pure data-driven*, serta memvalidasi bahwa input **HR + suhu kulit saja** (tanpa sensor lingkungan) sudah memberikan akurasi hampir setara (`RMSE = 0.268°C` vs `0.265°C`, `AUC = 0.915`).
  - **Ullah & Khan (2026)** menunjukkan bahwa tren kenaikan *Heart Rate* pada data deret waktu wearable pekerja di lingkungan panas ekstrem mampu memberikan peringatan dini rata-rata `14.2 ± 2.1 menit` sebelum ambang bahaya terlampaui, namun model sekuensial berat (*Attention-LSTM*) memerlukan sumber daya komputasi tinggi sehingga komputasi AI lebih ideal ditempatkan di sisi Posko/Dashboard.

---

## 2. Dataset Nyata yang Digunakan

Model dilatih menggunakan dataset *open-access* dari **Hongn et al. (2025)** (*Scientific Data*, 12:520; PhysioNet [`10.13026/zzf8-xv61`](https://doi.org/10.13026/zzf8-xv61) / Zenodo [`10.5281/zenodo.13993658`](https://doi.org/10.5281/zenodo.13993658)) yang tersimpan lokal di `ml/data/zenodo_13993658/`.

### A. Profil & Isi Dataset (Sesuai Hongn et al., 2025, Hal. 3–5)
- **Perangkat Perekam:** Gelang *Empatica E4* (dipasang di tangan non-dominan untuk meminimalkan *motion artifact*).
- **Subjek:** 36 partisipan sehat usia 19–30 tahun (`S01–S18` tahap v1 & `f01–f18` tahap v2, tercatat di `subject_info.csv`; 36 selesai `STRESS`, 31 selesai `ANAEROBIC`, 30 selesai `AEROBIC`).
- **Protokol Pengujian (3 Sesi di Hari Terpisah):**
  1. **`AEROBIC/`** (*Storer-Davis Bicycle Protocol*): Baseline 3 menit $\rightarrow$ bersepeda ~35 menit dengan kenaikan RPM (60–110 rpm) & resistansi bertahap (20–50%) $\rightarrow$ *cool-down* 3–4 menit $\rightarrow$ 2 menit diam.
  2. **`ANAEROBIC/`** (*Wingate Test*): Baseline 3 menit $\rightarrow$ 3–4 siklus sprint maksimal 30–45 detik diselingi *cool-down* 4 menit $\rightarrow$ 2 menit diam.
  3. **`STRESS/`**: Baseline 3 menit $\rightarrow$ Stroop Test / Trier Mental Challenge Test (TMCT) / tugas opini & hitung mundur diselingi blok istirahat 5 menit.
- **Berkas Sinyal yang Digunakan:**
  - `HR.csv` (**1 Hz**, tanpa filter sesuai Hongn et al., 2025, Hal. 7): Denyut jantung (BPM) — selaras dengan `MAX30102`.
  - `TEMP.csv` (**4 Hz**, di-resample ke **1 Hz** sesuai Lange et al., 2024, Sec. 4.3): Suhu kulit (°C) — selaras dengan `MCP9808`.
  - `tags.csv`: Timestamp penanda batas fase protokol spesifik v1 (`Sxx`) & v2 (`fxx`).
  - *(Sensor SpO₂ tidak tersedia pada Empatica E4; sensor EDA tidak dipakai karena perangkat SCaDA tidak menggunakan EDA).*

### B. Pembersihan Data (*Data Cleaning* dari `data_contraints.txt` & Hongn et al., 2025, Hal. 8–9)
- `STRESS/f07` & `STRESS/f13`: Dikecualikan (dock pelindung tidak dilepas / pemasangan gelang tidak pas).
- `STRESS/S02`: Dipotong sebelum baris duplikasi (`TEMP.csv` baris 6.195).
- `AEROBIC/S12`: Dilewati (tidak ada rekaman).
- Sesi terpecah Bluetooth (`AEROBIC/S11_a/b`, `ANAEROBIC/S16_a/b`, `STRESS/f14_a/b`): Diproses terpisah namun dikelompokkan ke ID subjek dasar (`S11`, `S16`, `f14`) agar nol *subject leakage*.

### C. Pemetaan Protokol Dataset ke 3 Kelas Target Fisik Murni
Berdasarkan evaluasi empiris Tahap 1 (*Iterasi 1 vs Iterasi 2* di [ml/log_implementasi_ai.md](file:///c:/Grimoire/Despro/ml/log_implementasi_ai.md)), blok tugas stres mental (`STRESS` kognitif) **dikeluarkan dari kelas beban fisik** karena tanpa sensor `EDA`, stres mental (duduk diam dengan HR ~80 bpm) identik dengan kondisi istirahat dan menurunkan akurasi hingga 43.67%. Dengan memfokuskan pada **3 kelas beban fisik murni** (total **3.055 *window* bersih**), akurasi MLP melonjak ke **74.85%**:

| ID | Nama Kelas | Sumber Segmen di Dataset (`tags.csv` v1/v2) | Makna Operasional di SCaDA |
| :---: | :--- | :--- | :--- |
| `0` | **`NORMAL_REST`** | Fase *baseline* awal (`AEROBIC`, `ANAEROBIC`, `STRESS`) + paruh kedua blok istirahat 5 menit `STRESS` (1.874 window) | Kondisi istirahat / beban ringan stabil |
| `1` | **`ACTIVE_STRAIN`** | Segmen beban inti sesi `AEROBIC` (setelah pemanasan awal hingga sebelum *cool-down*: `tags[-2]` pada v1, `tags[-3]` pada v2) (773 window) | Tubuh aktif mengalami beban fisik/fisiologis meningkat atau tinggi |
| `2` | **`RECOVERY`** | Fase *cool-down* aktif pasca-latihan (`AEROBIC` & pasca-sprint akhir `ANAEROBIC`, 4 menit pertama) (408 window) | Pekerja selesai dari puncak beban dan detak jantung sedang turun / memulih |

### D. Mitigasi *Domain Shift* (Ruang Latihan vs Lingkungan Panas APD)
1. **Pemisahan Peran Lapis 1 vs Lapis 2:** Ambang panas absolut ditangani **Lapis 1 (PSI Moran)** di ESP32; model ML pada Lapis 2 berfokus pada **dinamika pola tren** (`slope`, `std`, `ratio_up/down`) dan perubahan relatif.
2. **Online Adaptive Baseline Deltas (`delta_hr_base`, `delta_temp_base`):** Sistem mencatat *baseline* 2 menit awal pemakai secara *online* dan menghitung selisih perubahan terhadap *baseline* tersebut—mengatasi variasi detak jantung/suhu dasar tiap individu maupun lingkungan tanpa mendistorsi `StandardScaler` (terbukti lebih akurat dibanding *thermal shift* sepihak di `X_train`).
3. **Kesiapan *Fine-Tuning*:** Log CSV dari `dashboard/` atau `scripts/receiver.py` dapat digunakan untuk *fine-tuning* bobot model dengan data uji lapangan alat SCaDA sendiri.

---

## 3. Ekstraksi 11 Fitur (*Sliding Window* 60 Detik)

Mengikuti segmentasi **60 detik** pada **Hongn et al. (2025, Hal. 8 & Tabel 3)** dan **sliding window 60 detik dengan overlap 30 detik (50%) pada 1 Hz** dari **Lange et al. (2024, Sec. 4.3)**, sistem mengekstrak **11 fitur *online-computable*** dari `STATE.history`:

| No | Nama Fitur | Definisi | Tujuan |
| :---: | :--- | :--- | :--- |
| 1 | `hr_mean` | Rata-rata Heart Rate (BPM) | Mengukur level beban kardiovaskular dasar (*Hongn et al., 2025*) |
| 2 | `hr_slope` | Laju perubahan HR (BPM/menit) via regresi linear | Mendeteksi *cardiovascular drift* naik vs turun |
| 3 | `hr_std` | Standar deviasi HR dalam window | Mengukur variabilitas/fluktuasi HR (*Hongn et al., 2025*) |
| 4 | `hr_ratio_up` | Persentil 95% turunan pertama HR ($\Delta HR/\Delta t$) | Menangkap laju kenaikan HR tercepat (*Hongn et al., 2025, Tabel 3*) |
| 5 | `hr_ratio_down` | Persentil 5% turunan pertama HR ($\Delta HR/\Delta t$) | Menangkap laju penurunan HR saat *recovery* (*Hongn et al., 2025, Tabel 3*) |
| 6 | `temp_mean` | Rata-rata suhu kulit (°C) | Mengukur level termal permukaan (*Lange et al., 2024, Fig. 9c*) |
| 7 | `temp_slope` | Laju perubahan suhu kulit (°C/menit) | Mendeteksi pemanasan bertahap vs pendinginan |
| 8 | `psi_mean` | Rata-rata skor PSI (dihitung dari HR & Temp) | Mengetahui level regangan fisiologis rata-rata (*Moran et al., 1998*) |
| 9 | `psi_slope` | Laju perubahan skor PSI (/menit) | Mengukur kecepatan eskalasi menuju zona Bahaya |
| 10 | `delta_hr_base` | `hr_mean - baseline_hr` (2 menit awal pemakai) | Normalisasi adaptif terhadap HR istirahat tiap individu |
| 11 | `delta_temp_base` | `temp_mean - baseline_temp` (2 menit awal pemakai) | Normalisasi adaptif terhadap suhu kulit awal / lingkungan |

*(Catatan: `SpO2` tidak dimasukkan ke input MLP karena Empatica E4 tidak memiliki sensor SpO₂; pemantauan SpO₂ tetap aktif secara deterministik di Lapis 1 `psi_calculator.cpp`.)*

---

## 4. Pipeline Training Offline (Python)

### File: [ml/train_fatigue_mlp.py](file:///c:/Grimoire/Despro/ml/train_fatigue_mlp.py)
1. **Preprocessing & Windowing:**
   - Membaca `HR.csv` (1 Hz), `TEMP.csv` (di-resample 4 Hz $\rightarrow$ 1 Hz), dan `tags.csv` dari 96 sesi valid (36 subjek) di `ml/data/zenodo_13993658/extracted/Wearable_Dataset/`.
   - Membentuk *sliding window* **60 detik** (*overlap* 30 detik), menghitung skor PSI per detik dan *online baseline* 2 menit awal, lalu mengekstrak 11 fitur di atas.
   - Menerapkan **5-Fold Subject-Independent Cross-Validation (`GroupKFold(n_splits=5)`)** dengan *assertion* nol tumpang tindih subjek train/test (*Zhao & Bergmann, 2026, Sec. 2.3*; *Lange et al., 2024, Sec. 4.6*).
2. **Arsitektur Model & Benchmark Komparasi (Adaptasi Hongn et al., 2025):**
   - Standardisasi input (`StandardScaler`: menyimpan `mean` dan `std` tiap fitur).
   - **Model Utama (Deployment Browser) — MLP Neural Network:** `Input(11) → Dense(32, ReLU) → Dense(16, ReLU) → Dense(3, Softmax)` (**963 parameter**, regularisasi L2 `alpha = 0.10`, inferensi `< 1 ms` di browser).
   - **Model Pembanding (Benchmark Offline):** `Random Forest` (200 trees) dan `XGBoost` (200 trees) dengan *oversampling* pada data latih (*Hongn et al., 2025, Hal. 8*).
   - **Justifikasi Adaptasi Sensor (Tanpa EDA + Eksplorasi `TEMP.csv`):** Pada paper aslinya (*Hongn et al., 2025, Hal. 6*), penulis tidak menganalisis `TEMP.csv` dan mengandalkan `EDA` (*Empatica E4*). Sementara **Lange et al. (2024, Fig. 9c)** mengonfirmasi bahwa `TEMP` merupakan sinyal paling berpengaruh kedua setelah `EDA` (perbedaan daya spektral 39%). Konfigurasi hemat sensor SCaDA (`HR` + `TEMP` + `PSI`, tanpa `EDA`) terbukti mencapai **74.85% (MLP)** hingga **77.00% (Random Forest)** pada evaluasi *subject-independent* ketat.
3. **Output Artefak:**
   - **`dashboard/model_weights.json`** & **`dashboard/model_weights.js`**: Berisi `scaler_mean`, `scaler_std`, bobot & bias tiap layer MLP (`11×32`, `32×16`, `16×3`), daftar 3 label kelas, hasil benchmark 5-fold, dan 3 vektor *parity check*.

---

## 5. Integrasi ke Dashboard (`dashboard/`)

1. **`dashboard/model_weights.js`** *(Sudah dibuat di Tahap 1)*: Memuat `window.SCADA_MLP_WEIGHTS` agar dashboard berjalan 100% *offline* bahkan saat `index.html` dibuka langsung via `file:///`.
2. **`dashboard/app.js`** *(Tahap 2)*:
   - Mengelola *online baseline* pemakai (`baseHr`, `baseTemp`) dari 2 menit awal sesi.
   - Fungsi `extractWindowFeatures(history)`: Menghitung 11 fitur begitu terkumpul minimal 10 sampel (~15 detik).
   - Fungsi `predictFatigueMLP(features)`: Menjalankan `StandardScaler` + *forward pass* `ReLU` + `Softmax`, mengembalikan `{ label, confidence, probs }`.
3. **`dashboard/index.html` & `dashboard/style.css`** *(Tahap 3)*:
   - Memuat `<script src="model_weights.js"></script>` sebelum `app.js`.
   - Menambahkan badge/indikator **AI Trajectory** di kartu PSI (`NORMAL REST`, `ACTIVE STRAIN`, `RECOVERY` beserta *confidence %*).

---

## 6. Tahapan Implementasi & Verifikasi

1. **Tahap 1 — Preprocessing, Training, & Benchmark (`ml/train_fatigue_mlp.py`):** ***(Selesai — 2026-11-23)***
   - Berhasil mengolah 96 sesi (36 subjek $\rightarrow$ 2.934 *window* 60 detik bersih setelah filter *glitch* suhu 25–42°C) pada 3 kelas fisik & 11 fitur.
   - **Hasil Verifikasi 5-Fold *Subject-Independent CV*:** `MLP = 75.54% ± 5.15%`, `Random Forest = 77.55% ± 6.05%`, `XGBoost = 75.93% ± 5.25%`. File `dashboard/model_weights.json` & `model_weights.js` lulus validasi struktur via `node` (`11×32`, `32×16`, `16×3`, 3 *parity samples*).
2. **Tahap 2 — Integrasi Engine Inferensi di `dashboard/app.js` & `dashboard/ml_engine.js`:** ***(Selesai — 2026-11-23)***
   - Menambahkan *online baseline* (`maxSamples = 20`), `extractWindowFeatures()` (11 fitur + 6-sample HR smoothing), dan `predictFatigueMLP()`.
   - **Verifikasi:** Uji paritas 3 `parity_samples` via `node` (`MaxDiff ≤ 2.96e-6`) dan simulasi E2E (`REST 99.5%`, `STRAIN 73.4%`, `RECOVERY 99.0%`) lulus.
3. **Tahap 3 — Tampilan Badge AI Trajectory di `dashboard/index.html` & `dashboard/style.css`:** ***(Selesai — 2026-11-23)***
   - Menambahkan indikator **AI Trajectory** (`NORMAL REST`, `ACTIVE STRAIN`, `RECOVERY`) beserta persentase *confidence* di kartu PSI, mengubah warna status normal menjadi hijau (`.alert-safe`), dan menjalankan 3 putaran *recursive visual audit* di built-in browser AGY (`1440×900`, 0 console errors, nol *scrollbar*).
4. **Tahap 4 — Dokumentasi Akhir & Kebersihan Repo:** ***(Selesai — 2026-11-23)***
   - Menyelaraskan dokumentasi utama (`README.md`) dan menambahkan `ml/papers/` + `ml/data/` ke `.gitignore`. Detail lengkap histori di [ml/log_implementasi_ai.md](file:///c:/Grimoire/Despro/ml/log_implementasi_ai.md).

---

## 7. Landasan Pustaka Terverifikasi (`ml/papers/`)

Seluruh referensi berikut telah diunduh dan dibaca langsung PDF-nya:

1. **Moran, D. S., Shitzer, A., & Pandolf, K. B. (1998).** *A physiological strain index to evaluate heat stress.* American Journal of Physiology — Regulatory, Integrative and Comparative Physiology, 275(1), R129–R134.  
   DOI: [`10.1152/ajpregu.1998.275.1.R129`](https://doi.org/10.1152/ajpregu.1998.275.1.R129) | PDF: [Moran_1998_PSI.pdf](file:///c:/Grimoire/Despro/ml/papers/Moran_1998_PSI.pdf)  
   * **Dukungan ke Sistem:** Menjadi landasan matematis Lapis 1 (skala PSI `0–10` dari HR dan suhu, Eq. 4 & Tabel 1) yang terbukti dapat dihitung secara *online* pada seluruh fase termasuk istirahat dan *recovery* (berbeda dengan CHSI/ISI).

2. **Hongn, A., Bosch, F., Prado, L. E., Ferrández, J. M., & Bonomini, M. P. (2025).** *Wearable Physiological Signals under Acute Stress and Exercise Conditions.* Scientific Data (Nature Portfolio), 12, 520.  
   DOI: [`10.1038/s41597-025-04845-9`](https://doi.org/10.1038/s41597-025-04845-9) | Dataset: PhysioNet [`10.13026/zzf8-xv61`](https://doi.org/10.13026/zzf8-xv61) / Zenodo [`10.5281/zenodo.13993658`](https://doi.org/10.5281/zenodo.13993658) | PDF: [Hongn_2025_Scientific_Data_Wearable_Stress_Exercise.pdf](file:///c:/Grimoire/Despro/ml/papers/Hongn_2025_Scientific_Data_Wearable_Stress_Exercise.pdf)  
   * **Dukungan ke Sistem:** Sumber dataset nyata (*Empatica E4*, 36 subjek, protokol `AEROBIC`/`ANAEROBIC`/`STRESS` dengan `tags.csv`), justifikasi segmen 60 detik & fitur `HR` tanpa filter (`hr_mean`, `hr_std`, `hr_ratio_up/down`, Tabel 3), serta benchmark 4-kelas (`XGBoost` 84% dengan EDA, Tabel 4). Eksplorasi `TEMP.csv` yang belum dianalisis penulis menjadi kontribusi adaptasi SCaDA.

3. **Zhao, Y., & Bergmann, J. H. M. (2026).** *A physics-guided hybrid model for core body temperature estimation: Thermoregulation model with residual learning.* Expert Systems with Applications, 329, 133001.  
   DOI: [`10.1016/j.eswa.2026.133001`](https://doi.org/10.1016/j.eswa.2026.133001) | PDF: [Zhao_Bergmann_2026_ESWA.pdf](file:///c:/Grimoire/Despro/ml/papers/Zhao_Bergmann_2026_ESWA.pdf)  
   * **Dukungan ke Sistem:** Memperkuat desain **arsitektur hybrid 2-lapis terpisah (*decoupled*)** dibanding *pure data-driven* atau *physics-only*, membuktikan kelayakan varian input **hanya HR + suhu kulit** (`RMSE = 0.268°C`, `AUC = 0.915`, Tabel 4–5), serta menegaskan evaluasi berbasis *participant-level split*.

4. **Ullah, S. S., & Khan, A. (2026).** *Enhancing Construction Worker Safety in Extreme Heat: A Machine Learning Approach Utilizing Wearable Technology for Predictive Health Analytics.* arXiv:2604.19559v1.  
   DOI: [`10.48550/arXiv.2604.19559`](https://doi.org/10.48550/arXiv.2604.19559) | PDF: [Ullah_Khan_2026_arXiv_2604.19559.pdf](file:///c:/Grimoire/Despro/ml/papers/Ullah_Khan_2026_arXiv_2604.19559.pdf)  
   * **Dukungan ke Sistem:** Membuktikan pada 19 pekerja lapangan di suhu ekstrem bahwa tren kenaikan `HR` pada *window* 1 menit memberikan *lead time* peringatan dini `14.2 ± 2.1 menit` sebelum ambang fisiologis terlewati (Sec. IV.B) dengan akurasi uji 95.40% (*Attention-LSTM*), sekaligus menjadi alasan penempatan komputasi AI di sisi Posko/Dashboard.

5. **Lange, L., Wenzlitschke, N., & Rahm, E. (2024).** *Generating Synthetic Health Sensor Data for Privacy-Preserving Wearable Stress Detection.* Sensors, 24(10), 3052 (arXiv:2401.13327v2).  
   DOI: [`10.3390/s24103052`](https://doi.org/10.3390/s24103052) | PDF: [Lange_2024_arXiv_2401.13327.pdf](file:///c:/Grimoire/Despro/ml/papers/Lange_2024_arXiv_2401.13327.pdf)  
   * **Dukungan ke Sistem:** Menjadi rujukan teknis untuk *resampling* sinyal *Empatica E4* ke **1 Hz** dan **sliding window 60 detik (overlap 30 detik)** (Sec. 4.3), membuktikan secara kuantitatif bahwa **`TEMP` adalah sinyal paling berpengaruh kedua setelah `EDA`** (Fig. 9c), serta menegaskan evaluasi *subject-independent* (LOSO).
