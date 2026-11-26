---
title: Log Implementasi AI SCaDA (Living Document)
status: completed
stage: Tahap 1–5 Selesai
updated: 2026-11-26
tags:
  - scada
  - machine-learning
  - living-document
---

# Log Implementasi AI SCaDA (Living Document)

Dokumen ini mencatat seluruh progres teknis, hasil eksperimen, iterasi perbaikan, dan bukti verifikasi penerapan **Lapis 2 AI (*Fatigue Trajectory Classifier*)** pada sistem SCaDA dari Tahap 1 hingga Tahap 4.

---

## Ringkasan Progres Tahapan

| Tahap | Ruang Lingkup | Status | Artefak Utama |
| :---: | :--- | :---: | :--- |
| **Tahap 1** | Preprocessing dataset, training, & benchmark (`MLP` vs `RF` vs `XGBoost`) | **Selesai** | `ml/train_fatigue_mlp.py`, `dashboard/model_weights.json`, `dashboard/model_weights.js` |
| **Tahap 2** | Integrasi engine inferensi MLP ke `dashboard/app.js` & uji paritas Python vs JS | **Selesai** | `dashboard/ml_engine.js`, `dashboard/app.js` |
| **Tahap 3** | Tampilan badge **AI Trajectory** & *confidence %* di UI Dashboard + *recursive visual audit* | **Selesai** | `dashboard/index.html`, `dashboard/style.css` |
| **Tahap 4** | Penyelarasan akhir dokumentasi & kebersihan repo untuk laporan/sidang | **Selesai** | `README.md`, `.gitignore` |
| **Tahap 5** | Migrasi *single-source-of-truth* ke `dashboard-app/` (Vite + React + Tauri v2) dengan isolasi *baseline* multi-personel & sesi 30+ menit | **Selesai** | `dashboard-app/src/lib/aiEngine.ts`, `sessionEngine.ts`, `aiEngine.test.ts`, `multiNodeState.test.ts` |

---

## Tahap 1 — Preprocessing, Training, & Benchmark (`2026-11-23`)

### 1.1 Sumber Data & Konfigurasi Final
- **Dataset:** Hongn et al. (2025), *Scientific Data* 12:520 (`ml/data/zenodo_13993658/`, *Empatica E4*).
- **Pembersihan Data:** 96 sesi valid dari **36 subjek unik** (`STRESS/f07`, `STRESS/f13`, `AEROBIC/S12` dikecualikan; duplikasi `STRESS/S02` dipotong sebelum baris 6.195; folder terpecah `S11_a/b`, `S16_a/b`, `f14_a/b` dikelompokkan ke ID subjek dasar; *window* dengan *glitch* suhu `< 25°C` atau `> 42°C` seperti 207–235°C pada `S07_`, `S09`, `S02`, `S05` disaring).
- **Windowing:** `HR` (1 Hz) & `TEMP` (4 Hz $\rightarrow$ 1 Hz) pada *sliding window* **60 detik (*overlap* 30 detik)** menghasilkan **2.934 *window* bersih**:
  - `Class 0 (NORMAL_REST)`: 1.855 window
  - `Class 1 (ACTIVE_STRAIN)`: 706 window
  - `Class 2 (RECOVERY)`: 373 window
- **11 Fitur *Online-Computable* (Tanpa Ubah Firmware ESP32 & Tanpa `EDA`):**
  `hr_mean`, `hr_slope`, `hr_std`, `hr_ratio_up`, `hr_ratio_down`, `temp_mean`, `temp_slope`, `psi_mean`, `psi_slope`, `delta_hr_base`, `delta_temp_base`.

### 1.2 Riwayat Iterasi & Perbaikan Eksperimen

| Iterasi | Konfigurasi | Akurasi MLP (Unseen Subjects) | Temuan & Akar Masalah |
| :---: | :--- | :---: | :--- |
| **Iterasi 1 (Baseline Awal)** | 4 kelas (mencampur `STRESS` kognitif + `ANAEROBIC`), 7 fitur absolut, *Thermal Shift* di `X_train` saja, 80/20 split | **43.67%** (Macro F1: 40.38%) | Stres mental (HR ~80 bpm) tanpa sensor `EDA` bertabrakan dengan `NORMAL_STEADY` (F1 Kelas 2 = 0.18); *scaler* `temp_mean` terdistorsi oleh *Thermal Shift* sepihak; `tags[-2]` pada `AEROBIC` v2 salah melabeli blok *cool-down*. |
| **Iterasi 2** | 3 kelas fisik murni (`tags.csv` v1/v2), 11 fitur (+ `hr_ratio_up/down` & *online baseline delta*), **5-Fold *GroupKFold*** | **74.85% ± 5.63%** (Macro F1: 63.57%) | Akurasi MLP melonjak **+31,18 poin**, namun audit `StandardScaler` menemukan `std(temp_mean) = 23.4°C` akibat *glitch* sensor 200°C+. |
| **Iterasi 3 (Final Tahap 1)** | Iterasi 2 + filter batas fisiologis suhu (`25–42°C`) dan HR (`30–230 bpm`) | **75.54% ± 5.15%** (Macro F1: 64.25%) | `std(temp_mean)` turun wajar ke **`1.80°C`**; seluruh 3 model naik dan lebih stabil. |

### 1.3 Hasil Benchmark Final (5-Fold *Subject-Independent CV*, 36 Subjek)

| Model | Accuracy (Mean ± SD) | Macro Precision | Macro Recall | Macro F1 | Weighted F1 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **MLP (`11 → 32 → 16 → 3`, 963 params)** | **75.54% ± 5.15%** | 65.31% | 63.43% | **64.25%** | 75% |
| **Random Forest (200 trees)** | **77.55% ± 6.05%** | 68.60% | 69.00% | **68.54%** | 78% |
| **XGBoost (200 trees)** | **75.93% ± 5.25%** | 66.17% | 68.36% | **66.73%** | 77% |

**Aggregated Confusion Matrix — MLP (`rows = true`, `cols = pred [0=REST, 1=ACTIVE_STRAIN, 2=RECOVERY]`):**

| True \ Pred | `NORMAL_REST` | `ACTIVE_STRAIN` | `RECOVERY` | Support |
| :--- | :---: | :---: | :---: | :---: |
| **`NORMAL_REST`** | **1.651** | 132 | 72 | 1.855 |
| **`ACTIVE_STRAIN`** | 198 | **397** | 111 | 706 |
| **`RECOVERY`** | 113 | 92 | **168** | 373 |

*Catatan Komparasi Transparan terhadap Hongn et al. (2025, Tabel 4):* Paper asli mencapai 84% (4 kelas) menggunakan sensor penuh *Empatica E4* termasuk `EDA`. Konfigurasi hemat sensor SCaDA (`HR + TEMP + PSI`, tanpa `EDA`) mencapai **75.54% (MLP)** hingga **77.55% (Random Forest)** pada evaluasi *subject-independent* yang lebih ketat.

---

## Tahap 2 — Integrasi Engine Inferensi di `dashboard/` (`2026-11-23`)

### 2.1 Implementasi
- **[dashboard/ml_engine.js](file:///c:/Grimoire/Despro/dashboard/ml_engine.js)** *(Baru)*: Modul JavaScript murni (browser + Node.js) berisi *feature extractor* 11 fitur (`extractWindowFeatures`) dan *MLP forward pass* (`predictFatigueMLP`), dilengkapi *6-sample HR moving average* sebelum menghitung turunan pertama (`hr_ratio_up`/`hr_ratio_down`) untuk menyelaraskan `uint8_t heartRate` ESP32 dengan *Empatica E4*.
- **[dashboard/app.js](file:///c:/Grimoire/Despro/dashboard/app.js)**: Integrasi `STATE.aiBaseline` (`maxSamples: 20` sampel awal), `updateAiTrajectoryUI()`, dukungan mode `?demo=kalibrasi|rest|strain|recovery`, serta perbaikan urutan cabang alert HR (`< 40 || > 140` sebelum `< 50 || > 120`).

### 2.2 Bukti Verifikasi Node.js
- **Sintaks JS:** `model_weights.js`, `ml_engine.js`, `app.js` lulus semua.
- **Paritas Python vs JavaScript:**
  - `Class 0 (NORMAL_REST)`: `MaxDiff = 5.18e-7`
  - `Class 1 (ACTIVE_STRAIN)`: `MaxDiff = 3.88e-7`
  - `Class 2 (RECOVERY)`: `MaxDiff = 2.96e-6`
- **Simulasi End-to-End *Sliding Window* (integer `uint8_t` HR):**
  - `REST` $\rightarrow$ **`NORMAL_REST` (`99.5%`)**
  - `STRAIN` $\rightarrow$ **`ACTIVE_STRAIN` (`73.4%`)**
  - `RECOVERY` $\rightarrow$ **`RECOVERY` (`99.0%`)**

---

## Tahap 3 — Badge AI Trajectory & Recursive Visual Audit (`2026-11-23`)

### 3.1 Implementasi UI & Perbaikan *Recursive Improvement* (3 Putaran di Built-in Browser AGY)
- **[dashboard/index.html](file:///c:/Grimoire/Despro/dashboard/index.html)** & **[dashboard/style.css](file:///c:/Grimoire/Despro/dashboard/style.css)**: Menambahkan baris `#ai-trajectory-row` di dalam `#card-psi` dan mengganti `<script type="module">` menjadi `<script src="app.js" defer>` agar berjalan penuh lewat `file:///`.
- **Putaran 1 (Audit Awal `1440×900`):** Menemukan judul `#card-psi` *wrap* 2 baris, ketidaksejajaran `.metric-body`, dan footer terpotong ~13px di bawah `900px`. **Perbaikan:** Judul kartu disingkat menjadi `BEBAN FISIOLOGIS` (`mPSI · AI`), `margin-top: auto` pada `.metric-footer`, serta penyesuaian padding.
- **Putaran 2 (Audit 5 URL `?demo=`):** Tata letak `1440×900` rapi tanpa *scrollbar*, namun ditemukan bug `maxSamples: 80` mencemari `baseHr` pada `?demo=recovery`, status normal tampil abu-abu/kuning `.is-stale`, serta *glitch* suhu 200°C+ di data latih. **Perbaikan:** `maxSamples: 20`, warna hijau `.alert-safe .metric-status` (`#10b981`), penjaga `STATE.isDemoPreview`, dan filter suhu latih `25–42°C`.
- **Putaran 3 (Verifikasi Akhir Built-in Browser `1440×900`, 0 Console Errors):**
  - `?demo=kalibrasi` $\rightarrow$ `KALIBRASI (5/10)` (`--%`), status normal hijau.
  - `?demo=rest` $\rightarrow$ **`NORMAL REST` (`100%`)**, `SAFE`, status normal hijau (`#10b981`).
  - `?demo=strain` $\rightarrow$ **`ACTIVE STRAIN` (`73%`)**, `WARN`.
  - `?demo=recovery` $\rightarrow$ **`RECOVERY` (`99%`)**, `SAFE`, status normal hijau (`#10b981`).

---

## Tahap 4 — Dokumentasi Akhir & Kebersihan Repo (`2026-11-23`)
- **[README.md](file:///c:/Grimoire/Despro/README.md):** Menambahkan dokumentasi Lapis 2 AI (`MLP 11 -> 32 -> 16 -> 3`, offline di browser), memperbarui struktur direktori (`dashboard/`, `firmware/`, `ml/`), menyelaraskan panduan Quickstart `.ino` & mode pratinjau `?demo=`, serta melengkapi 5 referensi jurnal dan menghapus tautan `LICENSE` yang sudah tidak ada.
- **[.gitignore](file:///c:/Grimoire/Despro/.gitignore):** Menambahkan `ml/papers/` bersama `ml/data/` agar 5 PDF paper referensi (~10,7 MB) dan dataset mentah tetap eksklusif lokal.

---

## Tahap 5 — Integrasi Multi-Personel & Aplikasi Desktop Tauri v2 (`2026-11-25`)
- **Single Source of Truth (`@shared-ml`):** [dashboard-app/src/lib/aiEngine.ts](file:///c:/Grimoire/Despro/dashboard-app/src/lib/aiEngine.ts) mengimpor langsung [dashboard/ml_engine.js](file:///c:/Grimoire/Despro/dashboard/ml_engine.js) dan [dashboard/model_weights.json](file:///c:/Grimoire/Despro/dashboard/model_weights.json) tanpa menyalin bobot.
- **Isolasi *Online Baseline* Per Personel:** [dashboard-app/src/lib/sessionEngine.ts](file:///c:/Grimoire/Despro/dashboard-app/src/lib/sessionEngine.ts) mempartisi `aiBaseline` (`maxSamples: 20`), buffer riwayat (`1.800` titik / ~45 menit untuk grafik `1m | 5m | 15m | 30m`), dan status prediksi per `nodeId` sementara `extractWindowFeatures()` tetap otomatis memfilter *window* 60 detik terakhir berdasarkan `tsMs`.
- **Lokalisasi Label UI:** Label antarmuka pada [PsiHeroCard.tsx](file:///c:/Grimoire/Despro/dashboard-app/src/components/PsiHeroCard.tsx) disederhanakan menjadi **TREN KONDISI FISIK** (`ISTIRAHAT NORMAL`, `BEBAN AKTIF`, `PEMULIHAN`).
- **Verifikasi Otomatis (`Vitest`):** `11/11` unit test lulus, mencakup paritas `parity_samples` `model_weights.json` (toleransi `< 1e-4`), isolasi multi-node (`NORMAL_REST` vs `ACTIVE_STRAIN` vs `RECOVERY`), serta kompilasi penuh di bundel Tauri v2 (`npm run tauri:build`).

---

## Related Notes
- [[rencana_ai_dashboard]]
- [[DOKUMENTASI_SISTEM_SCADA]]
