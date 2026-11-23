# Ringkasan Paper: Zhao & Bergmann (2026)

- **Judul:** *A physics-guided hybrid model for core body temperature estimation: Thermoregulation model with residual learning*
- **Penulis:** Yuanzhe Zhao (University of Oxford), Jeroen H.M. Bergmann (University of Oxford & University of Southern Denmark)
- **Jurnal:** *Expert Systems With Applications*, Vol. 329 (2026), 133001
- **DOI:** https://doi.org/10.1016/j.eswa.2026.133001
- **Dataset Publik (Data Availability):** Loughborough University Research Repository (Havenith et al., 2024) — https://doi.org/10.17028/rd.lboro.26076577.v1

---

## 1. Metodologi Inti: Physics-Guided Hybrid Residual Learning

Paper ini **tidak** menggunakan PINN (*Physics-Informed Neural Network* yang memasukkan persamaan fisika ke *loss function*), melainkan **Residual Learning PIML** yang memisahkan peran model fisika dan neural network:

$$T_{\text{core,final}}(t) = T_{c,\text{physical}}(t) + \hat{\varepsilon}_t$$

### A. Lapis 1 — Modified Two-Node Thermoregulation Model (Fisika)
Berdasarkan model dua kompartemen Gagge (*Core* & *Skin*):
- **Substitusi Suhu Kulit:** Suhu kulit terukur dari sensor wearable ($T_{sk}$) langsung menggantikan node kulit hasil simulasi, sehingga pertukaran panas kulit–lingkungan ($q_{sk\to am}$) tidak perlu diselesaikan secara eksplisit.
- **Estimasi Panas Metabolik ($M$) dari HR:**
  $$M = M_0 + \left(\frac{MWC - M_0}{HR_{\max} - HR_0}\right)(HR - HR_0)$$
  dengan $HR_{\max} = 208 - 0.7 \cdot \text{age}$ dan $MWC = (19.45 - 0.133 \cdot \text{age}) \cdot m_{\text{body}}$ (asumsi standar: usia 30 tahun, massa 70 kg, $A_{\text{body}} = 1.8\text{ m}^2$, kerja mekanik eksternal $W = 0$).
- **Neraca Energi Suhu Inti ($T_c$):**
  $$\frac{dT_c}{dt} = \frac{A_{\text{body}}}{m_{cr} C_{cr}} \left(M - W - q_{cr\to sk} - q_{cr\to am}\right)$$
  - $q_{cr\to sk}$: perpindahan panas dari inti ke kulit melalui perfusi darah ($V_{bl}$, dipengaruhi vasodilatasi/vasokonstriksi) dan konduksi jaringan ($K_{\min}$).
  - $q_{cr\to am}$: pelepasan panas lewat pernapasan (sensibel & laten). Pada **varian sederhana (*simplified*)**, $T_a$ ditetapkan $25^\circ\text{C}$ dan $P_a = 1584\text{ Pa}$ sehingga **tidak butuh sensor suhu/kelembapan ruangan** (cukup `HR` + $T_{sk}$).

### B. Lapis 2 — Neural Network Residual Learner
- **Target Residual:** $\varepsilon_t = T_{c,\text{true}}(t) - T_{c,\text{physical}}(t)$.
- **Input Vector:** $\mathbf{x}_t = [HR, T_{sk}, T_a, RH, T_{c,\text{physical}}]_t$ (atau $[HR, T_{sk}, T_{c,\text{physical}}]_t$ untuk varian *simplified*), dinormalisasi *min-max scaling*, dibentuk menjadi *sliding window* sepanjang $k$ sampel (interval 1 menit).
- **3 Arsitektur Neural yang Dibandingkan** (Loss: MSE, Optimizer: Adam `lr=0.001`, Batch 32, Epoch 200, Early Stopping 30):

| Model | Struktur Layer | Window $k$ | Parameter | Ukuran | FLOPs/step | Latensi (CPU Laptop) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Hybrid-1D-CNN** | `Conv1D(32,k=3)+BN+ReLU+MaxPool` $\to$ `Conv1D(64,k=3)+BN+ReLU+MaxPool` $\to$ `Conv1D(96,k=3)+BN+ReLU+GlobalAvgPool` $\to$ `Dense(32)` $\to$ `Dense(1)` | 15 mnt | ~35k | ~140 KB | ~250k | ~50 ms |
| **Hybrid-LSTM** | `LSTM(64)+Drop(0.2)` $\to$ `LSTM(32)+Drop(0.2)` $\to$ `Dense(1)` | 10 mnt | ~31k | ~120 KB | ~600k | ~50 ms |
| **Hybrid-GRU** | `GRU(80)+Drop(0.2)` $\to$ `GRU(40)+Drop(0.2)` $\to$ `Dense(1)` | 10 mnt | ~32k | ~140 KB | ~700k | ~50 ms |

---

## 2. Dataset & Protokol Evaluasi
- **Sumber:** 22 partisipan sehat (12 pria, 10 wanita; usia 19–36 tahun), 77 uji coba, total **8.331 menit** (sampling 1 menit) di ruang iklim (*climatic chamber*) pada 6 kondisi lingkungan ($25\text{–}40^\circ\text{C}$, 20–50% RH, pakaian *permeable/impermeable coveralls*, dengan/tanpa radiasi surya $530\text{ W/m}^2$).
- **Sinyal:** HR (Equivital chest), suhu rektal (ground-truth $T_c$), suhu kulit kepala (iButtons), $T_a$, dan $RH$.
- **Pembagian Data (*Participant-Level Split*):** 10 subjek train (39 trial), 5 subjek validasi (17 trial), 7 subjek test (21 trial).

---

## 3. Hasil Evaluasi Utama (Test Set)

| Model | RMSE (°C) | MAE (°C) | $R^2$ | AUC ($T_c \ge 38.0^\circ\text{C}$) | Sensitivity | Specificity |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Hybrid-CNN (full input)** | **0.2652** | **0.2024** | **0.6383** | 0.903 | **0.765** | 0.886 |
| **Hybrid-CNN (simplified: HR + $T_{sk}$)** | 0.2675 | 0.2093 | 0.6319 | 0.915 | 0.709 | 0.888 |
| **Hybrid-LSTM** | 0.3097 | 0.2391 | 0.5569 | 0.859 | 0.672 | 0.880 |
| **Hybrid-GRU** | 0.3118 | 0.2421 | 0.5509 | 0.854 | 0.677 | 0.900 |
| **CNN-only** | 0.3220 | 0.2426 | 0.4668 | 0.839 | 0.613 | 0.917 |
| **EKF model** | 0.3860 | 0.2996 | 0.2339 | **0.918** | 0.589 | **0.990** |
| **Physics-only model** | 0.6042 | 0.5197 | -0.8772 | 0.790 | 0.604 | 0.745 |

- **Uji Noise HR ($\sigma = 5\text{–}50\text{ bpm}$):** **Hybrid-CNN** paling akurat untuk noise ringan–menengah ($\sigma \le 20\text{ bpm}$), sedangkan **Hybrid-LSTM** paling tangguh pada noise ekstrem ($\sigma = 50\text{ bpm}$, RMSE = `0.3532 °C`).
