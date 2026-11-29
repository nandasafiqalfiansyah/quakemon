# Quakemon

**Quakemon** adalah aplikasi web pemantau gempa bumi Indonesia real-time, prakiraan cuaca kota, blog berita gempa otomatis berbasis SEO, serta **REST API publik + dokumentasi interaktif OpenAPI 3.0.3** yang ditenagai data resmi **BMKG (TEWS)** dan **Open-Meteo**.

- 🌐 **Website Pembuat:** [https://ndav.my.id/](https://ndav.my.id/)
- 📦 **Repositori GitHub:** [https://github.com/nandasafiqalfiansyah/quakemon](https://github.com/nandasafiqalfiansyah/quakemon)

---

## Screenshots

### Gempa Terbaru & Peta Guncangan (BMKG)
![Quakemon Gempa Terbaru dan Peta Guncangan](public/assets/aistudio/Screenshot_2026-11-29_at_11.43.31_8efd2b4a.png)

### Prakiraan Cuaca Indonesia
![Quakemon Prakiraan Cuaca](public/assets/aistudio/Screenshot_2026-11-29_at_11.44.01_abb0c693.png)

### Blog Info Gempa Otomatis (SEO & TanStack Table)
![Quakemon Blog Info Gempa BMKG](public/assets/aistudio/Screenshot_2026-11-29_at_11.44.12_853cd208.png)

---

## ✨ Fitur Utama

### 1. Monitor Gempa Bumi Real-Time (BMKG TEWS)
- **Gempa Terbaru (`Terbaru`)**: Menampilkan magnitudo, kedalaman, klasifikasi kekuatan (`Ringan`, `Sedang`, `Kuat`), status potensi tsunami, koordinat episenter + tautan Google Maps, serta **Peta Guncangan (Shakemap)** lengkap dengan pratinjau lightbox layar penuh.
- **Gempa M≥5.0 (`M≥5.0`)**: Daftar 15 kejadian gempa terbaru berkekuatan ≥5.0 dengan pencarian wilayah dan filter tingkat magnitudo.
- **Gempa Dirasakan (`Dirasakan`)**: Daftar 15 kejadian gempa terbaru yang dirasakan masyarakat lengkap dengan skala intensitas **MMI**.
- **Auto-Refresh 30 Detik**: Pembaruan latar belakang otomatis setiap 30 detik yang dapat diaktifkan/nonaktifkan.

### 2. Prakiraan Cuaca Indonesia (`Cuaca`)
- **Kondisi Saat Ini**: Suhu, terasa seperti (*apparent temperature*), kelembapan, kecepatan & arah angin, curah hujan, tekanan udara, dan status kondisi cuaca WMO.
- **Prakiraan 12 Jam & 5 Hari**: Strip prakiraan per jam yang responsif serta ringkasan ramalan 5 hari ke depan.
- **Pemilihan Lokasi Fleksibel**: 7 kota cepat Indonesia (*Jakarta, Bandung, Surabaya, Yogyakarta, Denpasar, Medan, Makassar*), pencarian kota dinamis via Open-Meteo Geocoding, serta deteksi **GPS perangkat**.

### 3. Blog Info Gempa Otomatis & SEO (`Blog`)
- Membuat artikel info gempa secara otomatis dari feed resmi BMKG lengkap dengan analisis kedalaman, tips keselamatan, FAQ, dan gambar shakemap.
- Tampilan **Grid & Tabel interaktif** berbasis `@tanstack/react-table` (pencarian, filter kategori, pengurutan magnitudo/kedalaman/waktu, dan paginasi).
- URL artikel shareable (`?artikel=<slug>`) lengkap dengan meta OpenGraph/Twitter dinamis dan **Schema.org `NewsArticle` + `FAQPage` JSON-LD**.

### 4. Notifikasi Peringatan Dini & PWA
- **Notifikasi Gempa & Cuaca**: Pengaturan peringatan otomatis untuk gempa dirasakan / M≥5.0 dan cuaca ekstrem (hujan lebat, badai petir, peluang hujan ≥70%), lengkap dengan notifikasi in-app toast, izin notifikasi browser, dan tombol uji langsung (*Tes Gempa* & *Tes Cuaca*).
- **Progressive Web App (PWA)**: Dapat diinstal ke perangkat desktop maupun mobile dengan dukungan awareness mode offline.
- **Mode Terang & Gelap**: Mendukung tema *Light* dan *Dark* dengan penyimpanan preferensi lokal.

---

## 🔌 REST API & Dokumentasi Interaktif (`API`)

Quakemon menyediakan backend REST API lengkap di `/api/*` yang dapat diakses langsung baik di mode Express (`server.ts`) maupun saat dideploy di **Netlify Functions** (`netlify/functions/api.ts`).

### Link Dokumentasi Terpisah (Siap Dibagikan)
Dokumentasi API tersedia untuk keseluruhan fitur maupun terpisah antara **Gempa** dan **Cuaca**:

| Cakupan | Halaman Dokumentasi UI (Shareable) | Endpoint Katalog Docs | Spesifikasi OpenAPI 3.0.3 |
| :--- | :--- | :--- | :--- |
| **Semua API** | `/?tab=api` | `/api` · `/api/docs` | `/api/openapi.json` |
| **API Gempa** | `/?tab=api&doc=gempa` | `/api/gempa` · `/api/gempa/docs` · `/api/docs/gempa` | `/api/gempa/openapi.json` |
| **API Cuaca** | `/?tab=api&doc=cuaca` | `/api/cuaca` · `/api/cuaca/docs` · `/api/docs/cuaca` | `/api/cuaca/openapi.json` |

> **Catatan:** Membuka `/api/gempa/docs` atau `/api/cuaca/docs` langsung dari browser (`Accept: text/html`) otomatis mengarahkan ke tampilan dokumentasi interaktif UI (`/?tab=api&doc=gempa` atau `/?tab=api&doc=cuaca`), sedangkan request dengan `Accept: application/json` mengembalikan daftar endpoint terstruktur dalam format JSON.

### Daftar Endpoint API

Semua endpoint menggunakan method `GET` dan mengembalikan format JSON standar `{ ok, source, fetchedAt, data }`.

#### Gempa Bumi (BMKG)
| Endpoint | Deskripsi | Parameter Query / Path |
| :--- | :--- | :--- |
| `GET /api/earthquakes/latest` | Data gempa bumi terbaru (`autogempa.xml`) + metadata & shakemap | — |
| `GET /api/earthquakes/recent` | Hingga 15 gempa M≥5.0 terbaru | `level` (`all` \| `light` \| `moderate` \| `strong`), `q`, `limit` (`1–15`) |
| `GET /api/earthquakes/felt` | Hingga 15 gempa dirasakan (MMI) terbaru | `level` (`all` \| `light` \| `moderate` \| `strong`), `q`, `limit` (`1–15`) |
| `GET /api/earthquakes/summary` | Gabungan `latest`, `recent`, dan `felt` dalam 1 request | — |

#### Prakiraan Cuaca (Open-Meteo)
| Endpoint | Deskripsi | Parameter Query |
| :--- | :--- | :--- |
| `GET /api/weather/cities` | 7 kota preset Indonesia atau pencarian kota | `q` (opsional, minimal 2 karakter) |
| `GET /api/weather/forecast` | Cuaca saat ini, 12 jam, 5 hari & peringatan cuaca | `city` (default `jakarta`), atau pasangan `lat` & `lon` (+ opsional `name`) |

#### Blog Gempa, Peringatan & Sistem
| Endpoint | Deskripsi | Parameter Query / Path |
| :--- | :--- | :--- |
| `GET /api/blog/articles` | Daftar artikel berita gempa otomatis | `category`, `q`, `limit` (`1–50`, default `30`) |
| `GET /api/blog/articles/{slug}` | Detail artikel lengkap beserta Schema.org JSON-LD | `slug` (path parameter) |
| `GET /api/alerts` | Evaluasi peringatan gempa & cuaca aktif | `city` (default `jakarta`), atau `lat` & `lon` |
| `GET /api/health` | Status kesehatan server & uptime | — |
| `GET /api/openapi.json` | Spesifikasi OpenAPI 3.0.3 lengkap (`/api/gempa/openapi.json`, `/api/cuaca/openapi.json` untuk per fitur) | — |

### Contoh Penggunaan (`curl`)

```bash
# Ambil gempa bumi terbaru
curl -s https://gempa.ndav.my.id/api/earthquakes/latest

# Cari gempa dirasakan di wilayah Jawa (maksimal 5 data)
curl -s "https://gempa.ndav.my.id/api/earthquakes/felt?q=Jawa&limit=5"

# Prakiraan cuaca Bandung
curl -s "https://gempa.ndav.my.id/api/weather/forecast?city=bandung"

# Prakiraan cuaca berdasarkan koordinat GPS
curl -s "https://gempa.ndav.my.id/api/weather/forecast?lat=-6.9175&lon=107.6191&name=Bandung"

# Evaluasi peringatan gempa & cuaca aktif
curl -s "https://gempa.ndav.my.id/api/alerts?city=jakarta"
```

---

## 📦 Tech Stack

- **Frontend:** React 18, TypeScript, Vite 5, Tailwind CSS, TanStack Table (`@tanstack/react-table`), Lucide React Icons, `vite-plugin-pwa`
- **Backend / Serverless:** Node.js + Express (`server.ts`) & Netlify Functions (`netlify/functions/api.ts`)
- **Sumber Data:** BMKG TEWS (`autogempa.xml`, `gempaterkini.json`, `gempadirasakan.json`, Shakemap JPG) & Open-Meteo (Weather Forecast + Geocoding API)

---

## 🛠️ Menjalankan Secara Lokal

```bash
git clone https://github.com/nandasafiqalfiansyah/quakemon.git
cd quakemon
npm install
npm run dev
```

Aplikasi dan API akan berjalan di `http://localhost:3000`.

### Build Produksi & Deploy
```bash
# Build frontend (output ke folder dist/)
npm run build

# Jalankan server produksi (Express melayani API + static dist/)
npm start
```

Untuk **Netlify**, konfigurasi sudah tersedia di `netlify.toml` dan `public/_redirects` sehingga route SPA (`/?tab=...`) dan seluruh endpoint `/api/*` otomatis ditangani oleh `netlify/functions/api.ts`.

---

## ⚠️ Disclaimer

Seluruh data gempa bersumber langsung dari **BMKG (Badan Meteorologi, Klimatologi, dan Geofisika)** dan data cuaca dari **Open-Meteo**. Proyek ini ditujukan sebagai alat visualisasi dan antarmuka informasi; keakuratan maupun keterlambatan pembaruan mengikuti sumber data resmi masing-masing.

Dibuat oleh **[ndav.my.id](https://ndav.my.id/)** · Source code di **[GitHub](https://github.com/nandasafiqalfiansyah/quakemon)**.