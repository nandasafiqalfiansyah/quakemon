# Quakemon

**Quakemon** is a real-time Indonesian earthquake monitoring, weather forecast, and automated SEO earthquake blog web application powered by official BMKG (Badan Meteorologi, Klimatologi, dan Geofisika) and Open-Meteo data.

## Screenshots

### Gempa Terbaru & Peta Guncangan (BMKG)
![Quakemon Gempa Terbaru dan Peta Guncangan](public/assets/aistudio/Screenshot_2026-11-29_at_11.43.31_8efd2b4a.png)

### Prakiraan Cuaca Indonesia
![Quakemon Prakiraan Cuaca](public/assets/aistudio/Screenshot_2026-11-29_at_11.44.01_abb0c693.png)

### Blog Info Gempa Otomatis (SEO & TanStack Table)
![Quakemon Blog Info Gempa BMKG](public/assets/aistudio/Screenshot_2026-11-29_at_11.44.12_853cd208.png)

## 🔍 Key Features
- Displays **latest earthquakes** in real-time with auto-refresh every 30 seconds
- Lists **15 recent M≥5.0 earthquakes** and **15 felt earthquakes (MMI)** with search & magnitude filtering
- Integrates **BMKG Shakemap images** with full-screen lightbox preview
- Built-in **Indonesia Weather Forecast** with city search, GPS geolocation, 12-hour forecast, and 5-day outlook
- **Automated BMKG SEO Blog** powered by `@tanstack/react-table` (Grid/Table views, sorting, filtering, pagination, shareable article slugs, OpenGraph/Twitter cards, and Schema.org `NewsArticle` + `FAQPage` JSON-LD)
- Light and dark mode support with responsive layout across desktop and mobile

## 🔗 Data Sources
- [Latest Earthquake (XML)](https://data.bmkg.go.id/DataMKG/TEWS/autogempa.xml)
- [Recent Earthquakes M≥5.0 (JSON)](https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json)
- [Felt Earthquakes (JSON)](https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json)
- [Shakemap Images (JPG)](https://data.bmkg.go.id/DataMKG/TEWS/)
- [Open-Meteo Weather & Geocoding API](https://open-meteo.com/)

## 📦 Tech Stack
- React 18 & TypeScript
- Vite & Tailwind CSS
- TanStack Table (`@tanstack/react-table`)
- Lucide React Icons
- BMKG TEWS (XML & JSON) & Open-Meteo API

## 🛠️ Getting Started
```bash
git clone https://github.com/your-username/quakemon.git
cd quakemon
npm install
npm run dev
```

## 🧠 Contribution
Pull requests are welcome! Feel free to fork this repo and add features like map integration, push notifications, or data visualization.

## ⚠️ Disclaimer
All earthquake data is fetched directly from BMKG and weather data from Open-Meteo. This project is a data visualization tool and is not responsible for the accuracy, delay, or content of the information provided.

© 2025 Quakemon Project — Built with ❤️ for Indonesia.