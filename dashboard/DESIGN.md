# SCaDA Command Center — Design Specification (`DESIGN.md`)

Dokumen rancangan antarmuka untuk SCaDA Command Center (**stack terimplementasi: Vite + React + TypeScript + Tailwind CSS v4 + Tauri v2** di `dashboard-app/`) berdasarkan palet referensi pengguna (`#FDFDFF`, `#F42902`, `#B3FD00`) dan aturan kualitas visual `antislop-ui`.

---

## 1. Tujuan Layar & Keputusan Utama Operator (C-3, R-20)

Layar ini bukan dashboard admin generik. Satu keputusan utama yang dibuat operator posko dalam < 3 detik:
> **"Apakah ada personel yang sedang dalam kondisi darurat (SOS / kolaps / hipoksia), sedang menuju kelelahan panas kritis, atau seluruh tim aman beroperasi?"**

Hierarki visual disusun langsung mengikuti urutan keputusan tersebut:
1. **Lapisan 1 — Status Darurat Global & Daftar Personel (`WorkerRosterStrip`):** Agregasi `SOS` / `TERPUTUS` / `PRE-ALARM` / `WASPADA` lintas seluruh personel beserta pemilih personel & tombol **Tambah Personel**.
2. **Lapisan 2 — Indeks Komposit Utama (`BEBAN FISIOLOGIS (mPSI)` + `TREN KONDISI FISIK`):** Ringkasan beban fisiologis (0–10) beserta prediksi tren kondisi fisik (`ISTIRAHAT NORMAL` / `BEBAN AKTIF` / `PEMULIHAN`) sebagai kartu hero tanpa ikon hias.
3. **Lapisan 3 — Parameter Vital Pendukung (`HR`, `SpO2`, `Suhu Kulit`):** Tiga kartu pembacaan sensor mentah yang solid dengan ikon SVG mini `14px` redup di samping judul.
4. **Lapisan 4 — Tren Multi-Rentang (`1m | 5m | 15m | 30m`) & Log Transmisi:** Grafik garis dengan sumbu ganda (`HR` kiri, `mPSI` kanan) dan tabel riwayat berfilter (`Personel Ini` / `Semua`) dengan ekspor CSV & *auto-save* desktop.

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

| Kondisi | Banner Atas | Kartu `BEBAN FISIOLOGIS (mPSI)` | Badge `TREN KONDISI FISIK` | Aksi Primer |
| :--- | :--- | :--- | :--- | :--- |
| **Disconnected** | Netral `#FDFDFF`, border `#E2E5EC`, teks `#475569` | Solid `#FDFDFF`, nilai `--` | `MENUNGGU` (`#F1F5F9` / `#475569`) | Tombol `#B3FD00` + teks `#0F172A` (**Hubungkan USB LoRa**) |
| **Normal (`SAFE`)** | Strip tenang `#FDFDFF`, ikon `#B3FD00` + teks `#0F172A` | Solid `#FDFDFF`, bar `#059669` | `ISTIRAHAT NORMAL` (`#B3FD00` / `#0F172A`) atau `PEMULIHAN` (`#ECFDF5` / `#059669`) | Tombol **Putuskan** (`#FDFDFF` / `#0F172A`) |
| **Waspada (`PRE` / `WARN`)** | Tint amber `bg-amber-50`, border `#D97706` | Border `#D97706`, bar `#D97706` | `BEBAN AKTIF` (`#FEF3C7` / `#B45309`) | Tombol cepat **Lihat #N** bila terjadi pada personel lain |
| **Darurat (`SOS` / `CRIT`)** | **Glass elevated `#F42902`** (`rgba(244,41,2,0.92)` + `blur(12px)`), teks `#FDFDFF`, 1 glow fokus | Border 2px `#F42902`, tint `rgba(244,41,2,0.06)`, bar `#F42902` | Tetap tampil sebagai konteks sekunder (Lapis 1 `SOS` selalu menang) | Tombol **Lihat Personel #N** (`#B3FD00`) + **Akui & Bisukan Sirene (Esc)** (`#FDFDFF` / `#F42902`) |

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
  - Seluruh emoji dihapus dan diganti **SVG inline kustom** (`strokeWidth={1.8}`) di `Icons.tsx`: ikon aksi/status (`16px`/`20px`) serta **3 ikon mini `14px` redup** khusus pada 3 kartu sensor (`PulseIcon`, `OxygenDropletIcon`, `ThermometerIcon`), sementara kartu hero `BEBAN FISIOLOGIS (mPSI)` tetap bebas ikon agar hierarki asimetris terjaga.
- **Status Dot & Motion (R-19, R-31):**
  - Titik status hanya pada indikator koneksi Serial/LoRa (status nyata). Tidak ada animasi pulse berulang di kondisi normal. Transisi cepat (`150ms ease`) hanya untuk perubahan state kartu/tombol; efek penekanan visual hanya saat `SOS` aktif (dengan dukungan `prefers-reduced-motion`).

---

## 5. Komposisi Layout & Variasi Ritme (R-05, R-14)

Menghindari pola "4 kartu identik sejajar" dengan membedakan bobot visual berdasarkan prioritas keputusan:

1. **Sticky Glass Header (`sm:sticky` agar tidak menyita ruang di mobile `< 640px`):**
   - Kiri: Marka strip `#F42902` + `SCaDA POSKO` + pill status link + judul `Command Center Telemetri & Distress Monitor`.
   - Tengah: Strip tautan radio solid-compact (`NODE`, `RSSI`, `SNR`, `PAKET`, `TERAKHIR`).
   - Kanan: Tombol primer `#B3FD00` (**Hubungkan USB LoRa**) + tombol sekunder (**Putuskan**).
2. **Banner Status Keselamatan Global (Full Width):**
   - Mengagregasi kondisi lintas semua personel (`SOS` > `TERPUTUS` > `KRITIS` > `PRE-ALARM` > `WASPADA` > `NORMAL`).
   - Kondisi `SOS` menggunakan panel kaca-elevated `#F42902` lengkap dengan tombol **Lihat Personel #N** (jika sedang memantau pekerja lain) dan **Akui & Bisukan Sirene (Esc)**.
3. **Strip Daftar Personel (`WorkerRosterStrip`) & Dialog Native (`<dialog>`):**
   - Kartu pemilih kompak per pekerja (`#nodeId`, nama, status `LIVE`/`WASPADA`/`SOS`/`TERPUTUS`/`SIAGA`, `mPSI`, `HR`) + tombol **Edit** dan **Tambah Personel** (`WorkerFormDialog`).
   - Pada runtime desktop Tauri, tombol hubungkan membuka `PortPickerDialog` (`<dialog>` native) jika 0 atau >1 port ESP32 terdeteksi.
4. **Grid Metrik Asimetris (5/7 Kolom: Hero `mPSI` + 3 Sensor Pendukung):**
   - **Kolom Kiri (Hero Card):** **`BEBAN FISIOLOGIS (mPSI)`** — skor besar `0.0–10.0`, progress bar bersegmen ambang (`3.0` dan `6.5`), serta baris **`TREN KONDISI FISIK`** (`KALIBRASI` / `ISTIRAHAT NORMAL` / `BEBAN AKTIF` / `PEMULIHAN` + confidence).
   - **Kolom Kanan (3 Kartu Sensor):** Grid 3 kolom untuk **Denyut Jantung (BPM)**, **Saturasi Oksigen (%)**, dan **Suhu Kulit (°C)** dengan ikon SVG mini `14px` dan batas aman eksplisit.
5. **Analitik & Log (2 Kolom Proporsional 50% / 50%):**
   - **Kiri — Grafik Canvas Multi-Rentang (`1m | 5m | 15m | 30m`):** Sumbu kiri HR (`40–180 BPM`), sumbu kanan `mPSI` (`0.0`, `3.0`, `6.5`, `10`), kurva HR `#0F172A` solid, kurva `mPSI` putus-putus dengan warna dinamis sesuai ambang (`#059669` / `#D97706` / `#F42902`), dan timestamp sumbu X sejajar dengan awal/akhir kurva.
   - **Kanan — Log Transmisi:** Tabel solid dengan filter **Personel Ini / Semua**, kolom keputusan di awal (`Waktu`, `[Node]`, `Alarm`, `mPSI`, `HR`, `SpO2`, `Suhu`, `Gerak`, `RSSI`, `Pkt`), default 500 baris + **Tampilkan Semua** (hingga 20.000 baris sesi), serta tombol **Unduh CSV** dan **Bersihkan**.

---

## 6. Empty, Loading, dan Error States (R-27)

- **Belum Terhubung (Initial Empty State):** Menampilkan penyebab dan aksi konkret: *"Base Station belum terhubung. Colok ESP32 Receiver ke USB lalu klik Hubungkan USB LoRa."*
- **Terhubung, Menunggu Paket LoRa:** Menampilkan *"Port serial aktif (115200 baud). Menunggu paket pertama dari Wearable Node (LoRa 433 MHz)..."*
- **Link Terputus (`LOST`):** Menandai status tautan secara tegas dengan waktu paket terakhir diterima agar operator tahu angka terakhir sudah *stale*.

---

## 7. Invarian Teknis & Arsitektur Dual-Runtime (Web + Tauri v2)

- **Dual-Runtime dari Satu Codebase:**
  - *Transport layer* (`SerialTransport`) otomatis memakai `TauriSerialTransport` (`serialport v4` Rust IPC) saat berjalan sebagai aplikasi desktop Tauri dan `WebSerialTransport` (`navigator.serial`) saat berjalan di browser Chrome/Edge.
  - Menggunakan ulang [ml_engine.js](ml_engine.js) dan [model_weights.json](model_weights.json) secara langsung via alias `@shared-ml` (100% offline, tanpa duplikasi bobot).
- **100% Bebas Ketergantungan Jaringan Saat Runtime:** Nol CDN font atau ikon eksternal (font **Barlow** & **IBM Plex Mono** dibundel lokal via `@fontsource`, seluruh ikon berupa SVG inline).
- **Mode Pratinjau & Pengujian:** Mendukung `?demo=kalibrasi|rest|strain|recovery|sos|lost|multi|multi-sos` serta `window.ingestTelemetryLine()` / `window.getTelemetryState()`.
- **Aksesibilitas & Responsif (R-03, C-4):** Fokus keyboard terlihat jelas, shortcut `Esc` untuk membisukan sirene `SOS` aktif, target sentuh tombol >= 40px, dan tata letak turun rapi ke 1 kolom pada layar sempit tanpa overflow horizontal.
