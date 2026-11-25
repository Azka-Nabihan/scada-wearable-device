# SCaDA Command Center — Design Specification (`DESIGN.md`)

Dokumen rancangan antarmuka untuk revamp frontend SCaDA Command Center (**target stack: Vite + React**, dengan arsitektur siap dibungkus ke **Tauri** untuk aplikasi desktop native) berdasarkan palet referensi pengguna (`#FDFDFF`, `#F42902`, `#B3FD00`) dan aturan kualitas visual `antislop-ui`.

---

## 1. Tujuan Layar & Keputusan Utama Operator (C-3, R-20)

Layar ini bukan dashboard admin generik. Satu keputusan utama yang dibuat operator posko dalam < 3 detik:
> **"Apakah pekerja saat ini dalam kondisi darurat (SOS / kolaps / hipoksia), sedang menuju kelelahan panas kritis, atau aman beroperasi?"**

Hierarki visual disusun langsung mengikuti urutan keputusan tersebut:
1. **Lapisan 1 — Status Darurat & Tautan Radio:** Apakah ada `SOS` / `PRE-ALARM` aktif, dan apakah sinyal LoRa masih hidup (`LIVE` vs `LOST`)?
2. **Lapisan 2 — Indeks Komposit Utama (`mPSI` + `AI Trajectory`):** Ringkasan beban fisiologis (0–10) beserta lintasan AI (`NORMAL REST` / `ACTIVE STRAIN` / `RECOVERY`) sebagai kartu hero yang lebih dominan dibanding sensor mentah.
3. **Lapisan 3 — Parameter Vital Pendukung (`HR`, `SpO2`, `Suhu Kulit`):** Tiga kartu pembacaan sensor mentah yang solid, rapat, dan mudah dipindai.
4. **Lapisan 4 — Tren 60 Detik & Log Transmisi:** Grafik garis untuk melihat arah perubahan (naik vs pulih) dan tabel riwayat dengan ekspor CSV.

---

## 2. Arah Tema & Keputusan Glassmorphism (R-10, R-21)

### Tema: Light Industrial Instrument (High-Visibility Safety)
- **Alasan pemilihan tema terang (R-21):** Dashboard posko keselamatan lapangan dan demo ruangan terang membutuhkan keterbacaan tinggi tanpa pantulan layar, sekaligus memanfaatkan `#FDFDFF` (*Snowy White*) dari palet referensi sebagai kanvas utama yang bersih ala instrumen medis-industri.
- **Aturan Glassmorphism (Dose Cap R-10 — Maks. 2 Elemen):**
  Glassmorphism **tidak** diterapkan ke seluruh kartu, grafik, atau tabel karena akan meratakan hierarki visual, menurunkan kontras angka medis, dan membebani rendering Canvas 60 fps. Efek kaca (`backdrop-filter: blur(12px)`) dibatasi secara ketat hanya pada **2 permukaan lapisan atas**:
  1. **Sticky Command Bar (Header):** `rgba(253, 253, 255, 0.82)` + `backdrop-filter: blur(12px)` + border bawah tipis `1px solid #E2E8F0`. Memberi konteks ruang saat operator menggulir tabel log tanpa menutup total konten di bawahnya.
  2. **Elevated SOS / Pre-Alarm Banner (saat darurat aktif):** Lapisan kaca berwarna dengan kontras tinggi yang mengangkat status alarm ke *foreground* tertinggi.
- **Semua permukaan data lainnya tetap SOLID:** Kartu metrik, area Canvas grafik, dan tabel log menggunakan warna solid matte (`#FFFFFF` di atas `#F4F5F7` atau `#FDFDFF`) agar angka vital selalu tajam.

---

## 3. Sistem Warna & Batasan Semantik (R-01, R-29)

Palet dibatasi pada **3 warna inti netral + 1 aksen high-vis + 2 warna status keselamatan**:

| Peran Token | Hex / Value | Penggunaan & Batasan Ketat |
| :--- | :--- | :--- |
| `--bg-app` (Canvas) | `#F4F5F8` | Latar belakang utama aplikasi (sedikit redup agar kartu putih menonjol tanpa shadow berat). |
| `--bg-surface` (Card Solid) | `#FDFDFF` | Permukaan *Snowy White* solid untuk kartu metrik, grafik, dan tabel. |
| `--border-subtle` | `#E2E5EC` | Garis pemisah struktural 1px yang rapi dan flat. |
| `--ink-primary` | `#0F172A` | Teks utama, angka vital, dan teks di atas aksen `#B3FD00`. |
| `--ink-secondary` | `#475569` | Label metrik, unit, dan metadata sekunder (kontras >= 7:1 di atas `#FDFDFF`). |
| `--accent-hi-vis` (Yellow Punk) | `#B3FD00` | **Aksen terkontrol (key moments only):** tombol primer **Hubungkan USB LoRa**, pill status `LIVE` / `NORMAL`, dan highlight aktif. **Wajib** selalu berpasangan dengan teks `#0F172A` (kontras ~14.8:1) dan **dilarang** dipakai sebagai warna teks atau garis tipis di atas latar putih. |
| `--status-crit` (Red Orange) | `#F42902` | **Eksklusif darurat & kritis:** banner `SOS`, `mPSI >= 6.5`, `SpO2 < 90%`, tombol bisukan sirene, dan marka kecil `SCaDA` di header. Tidak boleh dipakai sebagai dekorasi normal agar tidak memicu *alarm blindness*. |
| `--status-warn` (Industrial Amber) | `#D97706` | Peringatan non-kritis: `PRE-ALARM`, `mPSI 3.0–6.4`, `SpO2 90–94%`, `ACTIVE STRAIN`, atau `TAUTAN TIDAK STABIL`. |
| `--status-safe` (Signal Green) | `#059669` | Teks/garis grafik kondisi normal/pemulihan (`RECOVERY`) di atas latar terang (kontras >= 4.5:1). |

### Gambaran Proporsi & Kombinasi Warna di Layar (60-30-10 Safety Rule)

Agar palet referensi tidak menyilaukan mata dan tetap mempertahankan semantik keselamatan, distribusi warna diatur ketat:

| Lapisan Visual | Proporsi Layar | Warna Latar | Warna Teks / Elemen | Rasio Kontras | Contoh Komponen |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Kanvas & Permukaan Data** | **~82%** | `#F4F5F8` / `#FDFDFF` | `#0F172A` (angka), `#475569` (label) | `17.5:1` / `7.4:1` | Latar aplikasi, kartu HR/SpO2/Suhu/mPSI, area grafik, tabel log. |
| **Sticky Glass Header** | **~8%** | `rgba(253,253,255,0.82)` + `blur(12px)` | `#0F172A`, border `#E2E5EC` | `> 14:1` | Bar navigasi atas, ringkasan `RSSI` / `SNR` / `PAKET`. |
| **Aksen High-Vis (`Yellow Punk`)** | **~6%** | `#B3FD00` | **Wajib `#0F172A`** (hitam pekat) | `14.8:1` | Tombol primer **Hubungkan USB LoRa**, pill status `LIVE`, status `NORMAL REST`. |
| **Status Kritis (`Red Orange`)** | **~2% normal / ~15% saat SOS** | `#F42902` (solid/glass saat SOS) atau `rgba(244,41,2,0.10)` (tint) | `#FDFDFF` di atas `#F42902`, atau `#B91C1C` di atas tint | `4.6:1` / `6.4:1` | Marka kecil `SCaDA`, banner `SOS / FULL DISTRESS`, nilai `mPSI >= 6.5`, garis ambang kritis grafik. |
| **Peringatan (`Industrial Amber`)** | **~2%** | `rgba(217,119,6,0.12)` | `#B45309` / `#D97706` | `5.0:1` | `PRE-ALARM`, `mPSI 3.0–6.4`, badge `ACTIVE STRAIN`, `TAUTAN TIDAK STABIL`. |

### Matriks Perubahan Warna per Kondisi Sistem

| Kondisi | Banner Atas | Kartu `mPSI` | Badge `AI Trajectory` | Aksi Primer |
| :--- | :--- | :--- | :--- | :--- |
| **Disconnected** | Netral `#FDFDFF`, border `#E2E5EC`, teks `#475569` | Solid `#FDFDFF`, nilai `--` | `MENUNGGU` (`#F1F5F9` / `#475569`) | Tombol `#B3FD00` + teks `#0F172A` (**Hubungkan USB LoRa**) |
| **Normal (`SAFE`)** | Strip tenang `#FDFDFF`, strip status `#B3FD00` + teks `#0F172A` | Solid `#FDFDFF`, bar `#059669` | `NORMAL REST` (`#B3FD00` / `#0F172A`) atau `RECOVERY` (`#ECFDF5` / `#047857`) | Tombol **Putuskan** (`#F1F5F9` / `#0F172A`) |
| **Waspada (`PRE` / `WARN`)** | Tint amber `rgba(217,119,6,0.12)`, border `#D97706` | Border `#D97706`, bar `#D97706` | `ACTIVE STRAIN` (`#FEF3C7` / `#B45309`) | Fokus pemantauan operator |
| **Darurat (`SOS` / `CRIT`)** | **Glass elevated `#F42902`** (`rgba(244,41,2,0.92)` + `blur(12px)`), teks `#FDFDFF`, 1 glow fokus | Border 2px `#F42902`, tint `rgba(244,41,2,0.06)`, bar `#F42902` | Tetap tampil sebagai konteks sekunder (Lapis 1 `SOS` selalu menang) | Tombol `#FDFDFF` + teks `#F42902` (**Akui / Bisukan Sirene (Esc)**) |

---

## 4. Tipografi, Radius, Elevasi & Ikonografi (R-04, R-06, R-11, R-12, R-13)

- **Tipografi (R-06 & 100% Offline via `@fontsource`):**
  - **UI & Heading:** **Barlow** (`@fontsource/barlow`, bobot `500`, `600`, `700`, fallback `system-ui, sans-serif`) — grotesk rendah-kontras sedikit *condensed* yang terinspirasi pelat instrumen pabrik & rambu keselamatan; memberi karakter *hardware tactical* yang serasi dengan palet `#F42902` + `#B3FD00` dan jauh dari *default* AI generik.
  - **Angka Telemetri & Data:** **IBM Plex Mono** (`@fontsource/ibm-plex-mono`, bobot `500`, `600`, `700`, fallback `ui-monospace, monospace`) dengan `font-variant-numeric: tabular-nums` pada seluruh nilai `HR`, `SpO2`, `Suhu`, `mPSI`, `RSSI`/`SNR`, dan timestamp — membedakan `0`/`O` dan `1`/`l` secara tegas serta mencegah *layout jitter* saat paket masuk tiap 1,5 detik.
  - Seluruh berkas `.woff2` dibundel lokal oleh Vite (nol CDN eksternal) agar konsisten lintas Windows/macOS/Linux saat offline.
- **Skala Border Radius (R-11):**
  - `4px`: Tag status kecil (`SAFE`, `WARN`, `CRIT`), badge sensor.
  - `8px`: Tombol aksi, baris tabel aktif, indikator tautan.
  - `14px`: Panel/kartu utama dan banner alarm.
  - Tidak ada tombol/kartu *pill* seragam di semua tempat.
- **Elevasi & Shadow (R-12) + Glow (R-13):**
  - Kartu metrik dan tabel duduk **flat** (`box-shadow: none`, hanya border `1px`).
  - Shadow hanya pada Sticky Header (saat scroll) dan Banner `SOS` aktif.
  - Glow (`box-shadow` berwarna) **dilarang** pada kondisi normal; maksimal 1 elemen saat kondisi `SOS` aktif untuk menarik perhatian segera.
- **Ikonografi & Anti-Emoji (R-04):**
  - Seluruh emoji di UI saat ini (`🔌`, `🛡️`, `🔕`, `📥`) dihapus dan diganti **SVG inline 16px/20px** yang relevan (konektor USB, perisai/peringatan, ikon suara mati, unduh) atau teks langsung.
- **Status Dot & Motion (R-19, R-31):**
  - Titik status hanya pada indikator koneksi Serial/LoRa (status nyata). Tidak ada animasi pulse berulang di kondisi normal. Transisi cepat (`150ms ease`) hanya untuk perubahan state kartu/tombol; efek penekanan visual hanya saat `SOS` aktif (dengan dukungan `prefers-reduced-motion`).

---

## 5. Komposisi Layout & Variasi Ritme (R-05, R-14)

Menghindari pola "4 kartu identik sejajar" dengan membedakan bobot visual berdasarkan prioritas keputusan:

1. **Sticky Glass Header:**
   - Kiri: Marka `SCaDA` (aksen strip/dot `#F42902` kecil) + judul ringkas `Command Center Telemetri`.
   - Tengah: Strip status tautan radio solid-compact (`NODE`, `TAUTAN`, `RSSI`, `SNR`, `PAKET`, `TERAKHIR`).
   - Kanan: Tombol primer `#B3FD00` (**Hubungkan USB LoRa**) + tombol sekunder (**Putuskan**).
2. **Banner Status Keselamatan (Full Width):**
   - Kondisi Normal: Strip tenang dan ringkas (`STATUS: NORMAL`) tanpa menyita tinggi layar berlebih.
   - Kondisi `PRE-ALARM` / `SOS`: Mengembang menjadi panel kaca-elevated beraksen `#D97706` / `#F42902` lengkap dengan tombol **Akui / Bisukan Sirene (Esc)**.
3. **Grid Metrik Asimetris (Hero + 3 Sensor Pendukung):**
   - **Kolom Kiri (Lebar ~42%, Hero Card):** **Beban Fisiologis (`mPSI`) + Lapis 2 AI (`AI Trajectory`)** — menampilkan skor besar `0.0–10.0`, progress bar bersegmen ambang (`3.0` dan `6.5`), serta blok AI Trajectory (`KALIBRASI` / `NORMAL REST` / `ACTIVE STRAIN` / `RECOVERY` + confidence).
   - **Kolom Kanan (Lebar ~58%, 3 Kartu Sensor):** Grid 3 kolom (atau 3 baris rapat di layar kecil) untuk **Denyut Jantung (BPM)**, **Saturasi Oksigen (%)**, dan **Suhu Kulit (°C)** dengan indikator batas aman eksplisit.
4. **Analitik & Log (2 Kolom Proporsional 55% / 45%):**
   - **Kiri — Grafik Canvas 60 Detik:** Judul berbasis keputusan (*"Arah Beban Kerja: HR & mPSI (60 Detik Terakhir)"*), garis ambang horizontal `mPSI 3.0` dan `6.5` yang jelas, kurva kontras tinggi di atas latar `#FDFDFF` (`#0F172A` / `#2563EB` untuk HR, `#F42902` putus-putus untuk mPSI).
   - **Kanan — Log Transmisi:** Tabel solid dengan kolom keputusan di awal (`Waktu`, `Alarm`, `mPSI`, `HR`, `SpO2`, `Suhu`, `Gerak`, `RSSI`) + tombol **Unduh CSV** dan **Bersihkan**.

---

## 6. Empty, Loading, dan Error States (R-27)

- **Belum Terhubung (Initial Empty State):** Menampilkan penyebab dan aksi konkret: *"Base Station belum terhubung. Colok ESP32 Receiver ke USB lalu klik Hubungkan USB LoRa."*
- **Terhubung, Menunggu Paket LoRa:** Menampilkan *"Port serial aktif (115200 baud). Menunggu paket pertama dari Wearable Node (LoRa 433 MHz)..."*
- **Link Terputus (`LOST`):** Menandai status tautan secara tegas dengan waktu paket terakhir diterima agar operator tahu angka terakhir sudah *stale*.

---

## 7. Invarian Teknis & Kesiapan Vite + React -> Tauri

- **Arsitektur Frontend (Vite + React) & Masa Depan Tauri:**
  - Pisahkan *transport layer* (`SerialTransport` — Web Serial API di browser vs `serialport` IPC di Tauri nanti) dari komponen UI React agar saat dibungkus Tauri tidak perlu menulis ulang antarmuka.
  - Gunakan ulang mesin inferensi [ml_engine.js](ml_engine.js) dan bobot [model_weights.json](model_weights.json) secara langsung (sudah UMD/ES-friendly dan 100% offline).
- **100% Bebas Ketergantungan Jaringan Saat Runtime:** Nol CDN font atau ikon eksternal (semua ikon berupa komponen SVG inline, font sistem / lokal dibundel oleh Vite).
- **Mode Pratinjau & Pengujian:** Pertahankan mode `?demo=kalibrasi|rest|strain|recovery` agar UI dapat diverifikasi tanpa hardware terhubung.
- **Aksesibilitas & Responsif (R-03, C-4):** Fokus keyboard terlihat jelas, shortcut `Esc` untuk membisukan sirene `SOS` tetap aktif, target sentuh tombol >= 40px, dan tata letak turun rapi ke 1 kolom pada layar sempit.
