<div align="center">
  <img src="public/favicon.svg" alt="Selah" width="110" />
  <h1>Selah</h1>
  <p><em>Pause. Reflect. Remember. A peaceful personal sermon journal and Bible study notebook.</em></p>
</div>

Selah is an offline-first sermon notebook and Bible study companion designed to help you capture sermons, attach scripture passages, photograph and OCR slides, and export your reflections—available on both web and Android.

---

## Features

- **Structured Sermon & Service Journal** — Organize sermons by service and preacher with dedicated sections for lessons, additional teachings, personal reflections, and automatic saving.
- **Offline Bible & Scripture Picker** — Read and link passages directly from bundled offline Bible translations (`KJV`, `ASV`, `WEB`, and Tagalog `ADB`).
- **Slide Capture & On-Device OCR** — Snap or import sermon slides with your camera, inspect them in the slide viewer, and extract slide text using ML Kit text recognition.
- **Distraction-Free Service Reader** — Revisit past sermons and linked scriptures in a clean reading view.
- **PDF Export & Sharing** — Export sermon notes to formatted PDFs and share them directly from your device.
- **Local SQLite Storage & ZIP Backups** — Stores everything locally (`sql.js` on web, Capacitor SQLite on Android) with full backup/restore support.

### Screenshots

| Home | Sermons | Offline Bible | Settings |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" alt="Selah Home" width="190" /> | <img src="docs/screenshots/sermons.png" alt="Selah Sermons" width="190" /> | <img src="docs/screenshots/bible.png" alt="Selah Offline Bible" width="190" /> | <img src="docs/screenshots/settings.png" alt="Selah Settings" width="190" /> |

### Brand & Mobile Assets

| Web Icon | Android Launcher | Android Splash |
| :---: | :---: | :---: |
| <img src="public/favicon.svg" alt="Selah Icon" width="84" /> | <img src="android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png" alt="Selah Android Icon" width="84" /> | <img src="android/app/src/main/res/drawable/splash.png" alt="Selah Splash" width="160" /> |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, React Router, Vite, Tailwind CSS
- **Database:** SQLite (`@capacitor-community/sqlite` on Android, `sql.js` on web)
- **Native & Utilities:** Capacitor (Camera, Filesystem, Share, ML Kit Text Recognition), jsPDF, JSZip, Zod

---

## Getting Started

### Prerequisites

- Node.js (v18+ recommended)
- npm

### Run Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. *(Optional)* Copy `.env.example` to `.env.local` if you need custom environment variables:
   ```bash
   cp .env.example .env.local
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

### Build & Android Sync

```bash
npm run build
npm run android:sync
```

For Android setup details, see [docs/ANDROID_INTEGRATION.md](docs/ANDROID_INTEGRATION.md).
