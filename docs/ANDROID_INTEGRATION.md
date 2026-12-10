# Selah — Native Android & Capacitor Integration Notes

## Phase 1 Foundation Status

### Implemented & Functional
- **Capacitor Configuration**: `capacitor.config.ts` configured for `app.selah.journal` (`webDir: "dist"`).
- **SQLite Abstraction (`src/database/`)**:
  - **Web / Preview**: Runs real SQLite 3 via `sql.js` (`public/sql-wasm.wasm`) with `PRAGMA foreign_keys = ON` and atomic binary persistence to IndexedDB (`selah_sqlite_storage`).
  - **Native Android**: `CapacitorSqliteDriver` wraps `@capacitor-community/sqlite` when `Capacitor.isNativePlatform()` is `true`.
- **Schema & Migrations (`src/database/migrations/001_initial_schema.ts`)**:
  - Creates all 12 normalized tables (`preachers`, `services`, `scriptures`, `lessons`, `lesson_scriptures`, `additional_notes`, `slides`, `reflections`, `translations`, `verse_cache`, `verse_collections`, `verse_bookmarks`) plus `app_preferences` and `_migrations`.

### Pending Native Android Provisioning (Scheduled for Phases 4–6)
1. **Android Project Generation (`npx cap add android`)**:
   - Not yet generated in Phase 1; run after Phase 1 build verification when preparing Android Studio / device testing.
2. **Native Camera & Filesystem (`@capacitor/camera`, `@capacitor/filesystem`)**:
   - Packages installed and integration interfaces defined in `src/services/camera/cameraService.ts` and `src/services/files/filesystemService.ts`.
   - Camera permissions (`CAMERA`, `READ_MEDIA_IMAGES`) and slide photo storage will be wired in **Phase 4** and verified on Android hardware in **Phase 6**.
3. **Google ML Kit Text Recognition (`src/services/ocr/ocrService.ts`)**:
   - On-device OCR only (no generative AI). Integration boundary established; native Android ML Kit plugin wiring is scheduled for **Phase 4** and device testing in **Phase 6**.
4. **Capacitor SQLite Android Verification**:
   - `CapacitorSqliteDriver` implements the exact `@capacitor-community/sqlite` contract, but requires building and running inside the generated Android project (Phase 6) to verify on-device persistence.
