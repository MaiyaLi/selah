import { Capacitor } from '@capacitor/core';
import JSZip from 'jszip';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { z } from 'zod';
import { dbManager } from '../../database/db';
import { runMigrations } from '../../database/migrations';
import { settingsRepository } from '../../repositories/settingsRepository';
import type { LastBackupInfo } from '../../types/domain';
import { getNowIsoTimestamp } from '../../utils/date';
import { filesystemService } from '../files/filesystemService';

export const SELAH_APP_DATA_VERSION = 3;
const BACKUP_FORMAT_ID = 'selah-backup-v1';
const DB_ARCHIVE_PATH = 'database/selah.sqlite';
const MANIFEST_ARCHIVE_PATH = 'manifest.json';

const REQUIRED_TABLES = [
  '_migrations',
  'preachers',
  'services',
  'scriptures',
  'lessons',
  'lesson_scriptures',
  'additional_notes',
  'slides',
  'reflections',
  'translations',
  'verse_cache',
  'verse_collections',
  'verse_bookmarks',
  'app_preferences',
] as const;

const BackupManifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT_ID),
  appName: z.literal('Selah'),
  appDataVersion: z.number().int().min(1),
  schemaMigrations: z.array(z.string()),
  createdAt: z.string().min(10),
  platform: z.enum(['web', 'android']),
  database: z.object({
    path: z.literal(DB_ARCHIVE_PATH),
    sizeBytes: z.number().int().positive(),
    sha256: z.string().min(16),
  }),
  counts: z.object({
    services: z.number().int().min(0),
    drafts: z.number().int().min(0),
    deletedServices: z.number().int().min(0),
    preachers: z.number().int().min(0),
    lessons: z.number().int().min(0),
    scriptures: z.number().int().min(0),
    additionalNotes: z.number().int().min(0),
    reflections: z.number().int().min(0),
    slides: z.number().int().min(0),
    bookmarks: z.number().int().min(0),
    collections: z.number().int().min(0),
  }),
  files: z.array(
    z.object({
      archivePath: z.string().min(1),
      slideFilePath: z.string().min(1),
      mimeType: z.string().min(1),
      sizeBytes: z.number().int().min(0),
      sha256: z.string().min(16),
    }),
  ),
});

export type BackupManifest = z.infer<typeof BackupManifestSchema>;

export interface CreatedBackupArchive {
  bytes: Uint8Array;
  blob: Blob;
  fileName: string;
  manifest: BackupManifest;
  info: LastBackupInfo;
}

export interface BackupInspectionResult {
  manifest: BackupManifest;
  dbBytes: Uint8Array;
  restoredFiles: Array<{
    slideFilePath: string;
    mimeType: string;
    bytes: Uint8Array;
  }>;
}

export type SqlJsFactory = () => Promise<SqlJsStatic>;

async function defaultSqlJsLoader(): Promise<SqlJsStatic> {
  return initSqlJs({
    locateFile: () => '/sql-wasm.wasm',
    useOldExtensionFunctions: false,
  });
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function validateSafeArchiveSlidePath(slideFilePath: string, archivePath: string): void {
  const cleanSlide = slideFilePath.replace(/\\/g, '/');
  const cleanArchive = archivePath.replace(/\\/g, '/');
  if (
    !cleanSlide.startsWith('selah_slides/') ||
    cleanSlide.includes('..') ||
    !cleanArchive.startsWith('files/') ||
    cleanArchive.includes('..')
  ) {
    throw new Error(`Invalid slide path found in backup manifest: ${slideFilePath}`);
  }
}

export const backupService = {
  async createBackupArchive(): Promise<CreatedBackupArchive> {
    const driver = await dbManager.getDriver();
    const createdAt = getNowIsoTimestamp();
    const dateStamp = createdAt.slice(0, 10);
    const timeStamp = createdAt.slice(11, 19).replace(/:/g, '');
    const fileName = `selah-backup-${dateStamp}-${timeStamp}.zip`;

    const dbBytes = await driver.exportDatabaseBytes();
    const dbSha256 = await filesystemService.computeFileHash(dbBytes);

    const [
      migrationsRows,
      slideRows,
      servicesActive,
      draftsActive,
      servicesDeleted,
      preachersCount,
      lessonsCount,
      scripturesCount,
      notesCount,
      reflectionsCount,
      bookmarksCount,
      collectionsCount,
    ] = await Promise.all([
      driver.query<{ id: string }>('SELECT id FROM _migrations ORDER BY id ASC;'),
      driver.query<{
        id: string;
        file_path: string;
        thumbnail_path: string | null;
        mime_type: string | null;
      }>('SELECT id, file_path, thumbnail_path, mime_type FROM slides ORDER BY created_at ASC;'),
      driver.query<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM services WHERE deleted_at IS NULL AND is_draft = 0;',
      ),
      driver.query<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM services WHERE deleted_at IS NULL AND is_draft = 1;',
      ),
      driver.query<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM services WHERE deleted_at IS NOT NULL;',
      ),
      driver.query<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM preachers WHERE deleted_at IS NULL;',
      ),
      driver.query<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM lessons WHERE deleted_at IS NULL;',
      ),
      driver.query<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM scriptures;'),
      driver.query<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM additional_notes WHERE deleted_at IS NULL;',
      ),
      driver.query<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM reflections;'),
      driver.query<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM verse_bookmarks WHERE deleted_at IS NULL;',
      ),
      driver.query<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM verse_collections WHERE deleted_at IS NULL;',
      ),
    ]);

    const zip = new JSZip();
    zip.file(DB_ARCHIVE_PATH, dbBytes);

    const fileEntries: BackupManifest['files'] = [];
    const seenSlidePaths = new Set<string>();

    for (const row of slideRows) {
      const pathsToInclude = [row.file_path, row.thumbnail_path].filter(
        (p): p is string => Boolean(p && p.trim()),
      );

      for (const slidePath of pathsToInclude) {
        if (seenSlidePaths.has(slidePath)) continue;
        seenSlidePaths.add(slidePath);

        const stored = await filesystemService.readSlideBytes(slidePath);
        if (!stored) {
          throw new Error(
            `Cannot create a complete backup because slide image "${slidePath}" is missing from local storage.`,
          );
        }

        const archivePath = `files/${slidePath.replace(/^\/+/, '')}`;
        const sha256 = await filesystemService.computeFileHash(stored.bytes);
        zip.file(archivePath, stored.bytes);

        fileEntries.push({
          archivePath,
          slideFilePath: slidePath,
          mimeType: row.mime_type || stored.mimeType || 'image/jpeg',
          sizeBytes: stored.bytes.byteLength,
          sha256,
        });
      }
    }

    const platform =
      Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
        ? 'android'
        : 'web';

    const manifest: BackupManifest = {
      format: BACKUP_FORMAT_ID,
      appName: 'Selah',
      appDataVersion: SELAH_APP_DATA_VERSION,
      schemaMigrations: migrationsRows.map((m) => m.id),
      createdAt,
      platform,
      database: {
        path: DB_ARCHIVE_PATH,
        sizeBytes: dbBytes.byteLength,
        sha256: dbSha256,
      },
      counts: {
        services: Number(servicesActive[0]?.cnt ?? 0),
        drafts: Number(draftsActive[0]?.cnt ?? 0),
        deletedServices: Number(servicesDeleted[0]?.cnt ?? 0),
        preachers: Number(preachersCount[0]?.cnt ?? 0),
        lessons: Number(lessonsCount[0]?.cnt ?? 0),
        scriptures: Number(scripturesCount[0]?.cnt ?? 0),
        additionalNotes: Number(notesCount[0]?.cnt ?? 0),
        reflections: Number(reflectionsCount[0]?.cnt ?? 0),
        slides: slideRows.length,
        bookmarks: Number(bookmarksCount[0]?.cnt ?? 0),
        collections: Number(collectionsCount[0]?.cnt ?? 0),
      },
      files: fileEntries,
    };

    zip.file(MANIFEST_ARCHIVE_PATH, JSON.stringify(manifest, null, 2));

    const zipBytes = await zip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    const info: LastBackupInfo = {
      timestamp: createdAt,
      fileName,
      sizeBytes: zipBytes.byteLength,
      serviceCount:
        manifest.counts.services + manifest.counts.drafts,
      slideCount: manifest.counts.slides,
      appDataVersion: SELAH_APP_DATA_VERSION,
    };

    await settingsRepository.setLastBackupInfo(info);

    const blob = new Blob([toArrayBuffer(zipBytes)], {
      type: 'application/zip',
    });

    return {
      bytes: zipBytes,
      blob,
      fileName,
      manifest,
      info,
    };
  },

  async inspectBackupArchive(
    zipBytes: Uint8Array,
    sqlJsLoader: SqlJsFactory = defaultSqlJsLoader,
  ): Promise<BackupInspectionResult> {
    if (zipBytes.byteLength === 0) {
      throw new Error('The selected backup file is empty.');
    }

    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(zipBytes);
    } catch {
      throw new Error(
        'The selected file is not a valid ZIP archive or is corrupted.',
      );
    }

    const manifestEntry = zip.file(MANIFEST_ARCHIVE_PATH);
    if (!manifestEntry) {
      throw new Error(
        'Backup manifest (manifest.json) is missing. This file is not a valid Selah backup.',
      );
    }

    let rawManifestJson: unknown;
    try {
      const text = await manifestEntry.async('string');
      rawManifestJson = JSON.parse(text);
    } catch {
      throw new Error('Backup manifest is malformed or unreadable JSON.');
    }

    const parsedManifest = BackupManifestSchema.safeParse(rawManifestJson);
    if (!parsedManifest.success) {
      throw new Error(
        'Backup manifest structure is invalid or from an unrecognized archive format.',
      );
    }
    const manifest = parsedManifest.data;

    if (manifest.appDataVersion > SELAH_APP_DATA_VERSION) {
      throw new Error(
        `This backup requires Selah data version ${manifest.appDataVersion}, which is newer than this version (${SELAH_APP_DATA_VERSION}). Please update Selah before restoring.`,
      );
    }

    const dbEntry = zip.file(manifest.database.path);
    if (!dbEntry) {
      throw new Error('Backup archive is missing the SQLite database file.');
    }

    const dbBytes = await dbEntry.async('uint8array');
    if (dbBytes.byteLength !== manifest.database.sizeBytes) {
      throw new Error(
        'Backup database file size does not match the manifest. The archive may be incomplete or corrupted.',
      );
    }

    const actualDbHash = await filesystemService.computeFileHash(dbBytes);
    if (actualDbHash !== manifest.database.sha256) {
      throw new Error(
        'Backup database checksum mismatch. The archive appears corrupted or modified.',
      );
    }

    // Validate image entries & checksums
    const restoredFiles: BackupInspectionResult['restoredFiles'] = [];
    const validatedPaths = new Set<string>();

    for (const fileMeta of manifest.files) {
      validateSafeArchiveSlidePath(fileMeta.slideFilePath, fileMeta.archivePath);
      const entry = zip.file(fileMeta.archivePath);
      if (!entry) {
        throw new Error(
          `Backup archive is missing slide image "${fileMeta.slideFilePath}".`,
        );
      }
      const fileBytes = await entry.async('uint8array');
      if (fileBytes.byteLength !== fileMeta.sizeBytes) {
        throw new Error(
          `Slide image "${fileMeta.slideFilePath}" size mismatch in backup archive.`,
        );
      }
      const actualHash = await filesystemService.computeFileHash(fileBytes);
      if (actualHash !== fileMeta.sha256) {
        throw new Error(
          `Checksum mismatch for slide image "${fileMeta.slideFilePath}". Backup verification failed.`,
        );
      }

      validatedPaths.add(fileMeta.slideFilePath);
      restoredFiles.push({
        slideFilePath: fileMeta.slideFilePath,
        mimeType: fileMeta.mimeType,
        bytes: fileBytes,
      });
    }

    // Validate SQLite database integrity, schema, and slide file references in an isolated instance
    const SQL = await sqlJsLoader();
    let testDb: InstanceType<SqlJsStatic['Database']> | null = null;
    try {
      testDb = new SQL.Database(dbBytes);

      const integrityStmt = testDb.prepare('PRAGMA integrity_check;');
      let integrityOk = false;
      if (integrityStmt.step()) {
        const res = integrityStmt.getAsObject() as { integrity_check?: string };
        integrityOk = String(res.integrity_check ?? '').toLowerCase() === 'ok';
      }
      integrityStmt.free();
      if (!integrityOk) {
        throw new Error('SQLite integrity check failed for the backup database.');
      }

      const tableStmt = testDb.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table';",
      );
      const tableNames = new Set<string>();
      while (tableStmt.step()) {
        const row = tableStmt.getAsObject() as { name?: string };
        if (row.name) tableNames.add(row.name);
      }
      tableStmt.free();

      for (const reqTable of REQUIRED_TABLES) {
        if (!tableNames.has(reqTable)) {
          throw new Error(
            `Backup database is incomplete (missing "${reqTable}" table).`,
          );
        }
      }

      const slideStmt = testDb.prepare(
        'SELECT file_path, thumbnail_path FROM slides;',
      );
      while (slideStmt.step()) {
        const row = slideStmt.getAsObject() as {
          file_path?: string;
          thumbnail_path?: string | null;
        };
        if (row.file_path && !validatedPaths.has(row.file_path)) {
          slideStmt.free();
          throw new Error(
            `Backup archive is missing referenced slide photograph "${row.file_path}".`,
          );
        }
        if (row.thumbnail_path && !validatedPaths.has(row.thumbnail_path)) {
          slideStmt.free();
          throw new Error(
            `Backup archive is missing referenced slide thumbnail "${row.thumbnail_path}".`,
          );
        }
      }
      slideStmt.free();
    } catch (err) {
      if (err instanceof Error) throw err;
      throw new Error('Failed to validate backup SQLite database structure.');
    } finally {
      testDb?.close();
    }

    return {
      manifest,
      dbBytes,
      restoredFiles,
    };
  },

  async restoreFromBackupArchive(
    inspection: BackupInspectionResult,
  ): Promise<void> {
    const driver = await dbManager.getDriver();

    // Capture full pre-restore rollback snapshot
    const previousDbBytes = await driver.exportDatabaseBytes();
    const previousFiles = await filesystemService.listAllSlideFiles();

    let dbReplaced = false;
    let filesCleared = false;

    try {
      await driver.replaceDatabaseBytes(inspection.dbBytes);
      dbReplaced = true;

      // Ensure migrations are up to date if restoring from an earlier compatible version
      await runMigrations(driver);

      await filesystemService.clearAllSlideFiles();
      filesCleared = true;

      for (const item of inspection.restoredFiles) {
        await filesystemService.writeSlideFileAtExactPath(
          item.slideFilePath,
          item.bytes,
          item.mimeType,
        );
      }

      // Post-restore sanity check on restored database & files
      await driver.query<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM services;');
      for (const item of inspection.restoredFiles) {
        const exists = await filesystemService.fileExists(item.slideFilePath);
        if (!exists) {
          throw new Error(
            `Verification failed after writing slide file "${item.slideFilePath}".`,
          );
        }
      }
    } catch (err) {
      // Atomic rollback so failed restore never leaves partial state
      if (filesCleared) {
        try {
          await filesystemService.clearAllSlideFiles();
          for (const prev of previousFiles) {
            await filesystemService.writeSlideFileAtExactPath(
              prev.path,
              prev.bytes,
              prev.mimeType,
            );
          }
        } catch {
          // Best-effort file rollback
        }
      }
      if (dbReplaced) {
        try {
          await driver.replaceDatabaseBytes(previousDbBytes);
        } catch {
          // Best-effort DB rollback
        }
      }
      throw new Error(
        `Restoration failed and your previous data was preserved: ${
          err instanceof Error ? err.message : 'Unexpected restoration error.'
        }`,
      );
    }
  },
};
