import { Capacitor } from '@capacitor/core';
import { dbManager } from '../database/db';
import { filesystemService } from '../services/files/filesystemService';
import type {
  AppPreferences,
  DatabaseStorageInfo,
  LastBackupInfo,
  ThemeMode,
} from '../types/domain';
import { getNowIsoTimestamp } from '../utils/date';

interface PrefRow {
  key: string;
  value: string;
}

interface CountRow {
  cnt: number;
}

export const settingsRepository = {
  async getPreferences(): Promise<AppPreferences> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<PrefRow>(
      'SELECT key, value FROM app_preferences;',
    );
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const rawTheme = map.get('theme');
    const theme: ThemeMode =
      rawTheme === 'dark' || rawTheme === 'system' ? rawTheme : 'light';
    const defaultTranslation = map.get('defaultTranslation') || 'WEB';
    return { theme, defaultTranslation };
  },

  async setTheme(theme: ThemeMode): Promise<void> {
    const driver = await dbManager.getDriver();
    await driver.run(
      `INSERT INTO app_preferences (key, value, updated_at)
       VALUES ('theme', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
      [theme, getNowIsoTimestamp()],
    );
  },

  async setDefaultTranslation(code: string): Promise<void> {
    const driver = await dbManager.getDriver();
    await driver.transaction(async () => {
      await driver.run('UPDATE translations SET is_default = 0;', []);
      await driver.run('UPDATE translations SET is_default = 1 WHERE code = ?;', [code]);
      await driver.run(
        `INSERT INTO app_preferences (key, value, updated_at)
         VALUES ('defaultTranslation', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
        [code, getNowIsoTimestamp()],
      );
    });
  },

  async getLastBackupInfo(): Promise<LastBackupInfo | null> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<PrefRow>(
      "SELECT key, value FROM app_preferences WHERE key = 'lastBackupInfo' LIMIT 1;",
    );
    if (rows.length === 0) return null;
    try {
      const parsed = JSON.parse(rows[0].value) as LastBackupInfo;
      if (parsed && typeof parsed.timestamp === 'string') {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  },

  async setLastBackupInfo(info: LastBackupInfo): Promise<void> {
    const driver = await dbManager.getDriver();
    await driver.run(
      `INSERT INTO app_preferences (key, value, updated_at)
       VALUES ('lastBackupInfo', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
      [JSON.stringify(info), getNowIsoTimestamp()],
    );
  },

  async getStorageInfo(): Promise<DatabaseStorageInfo> {
    const driver = await dbManager.getDriver();
    const results = await Promise.all([
      driver.getEstimatedSizeBytes(),
      filesystemService.getSlidesTotalSizeBytes(),
      driver.supportsFts5(),
      this.getLastBackupInfo(),
      driver.query<CountRow>(
        'SELECT COUNT(*) AS cnt FROM services WHERE deleted_at IS NULL AND is_draft = 0;',
      ),
      driver.query<CountRow>(
        'SELECT COUNT(*) AS cnt FROM services WHERE deleted_at IS NULL AND is_draft = 1;',
      ),
      driver.query<CountRow>(
        'SELECT COUNT(*) AS cnt FROM services WHERE deleted_at IS NOT NULL;',
      ),
      driver.query<CountRow>(
        'SELECT COUNT(*) AS cnt FROM preachers WHERE deleted_at IS NULL;',
      ),
      driver.query<CountRow>(
        'SELECT COUNT(*) AS cnt FROM verse_bookmarks WHERE deleted_at IS NULL;',
      ),
      driver.query<CountRow>(
        'SELECT COUNT(*) AS cnt FROM verse_collections WHERE deleted_at IS NULL;',
      ),
      driver.query<CountRow>('SELECT COUNT(*) AS cnt FROM translations;'),
      driver.query<CountRow>(
        `SELECT COUNT(*) AS cnt FROM slides sl
         INNER JOIN services s ON s.id = sl.service_id
         WHERE s.deleted_at IS NULL;`,
      ),
    ]);

    const [
      sizeBytes,
      slideStorageBytes,
      fts5Supported,
      lastBackup,
      servicesRes,
      draftsRes,
      deletedRes,
      preachersRes,
      bookmarksRes,
      collectionsRes,
      translationsRes,
      slidesRes,
    ] = results;

    const platform =
      Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
        ? 'android'
        : 'web';

    return {
      engine: driver.engine,
      platform,
      databaseName: driver.databaseName,
      estimatedSizeBytes: sizeBytes,
      slideStorageBytes,
      totalStorageBytes: sizeBytes + slideStorageBytes,
      fts5Supported,
      lastBackup,
      counts: {
        services: Number(servicesRes[0]?.cnt ?? 0),
        drafts: Number(draftsRes[0]?.cnt ?? 0),
        deletedServices: Number(deletedRes[0]?.cnt ?? 0),
        preachers: Number(preachersRes[0]?.cnt ?? 0),
        bookmarks: Number(bookmarksRes[0]?.cnt ?? 0),
        collections: Number(collectionsRes[0]?.cnt ?? 0),
        translations: Number(translationsRes[0]?.cnt ?? 0),
        slides: Number(slidesRes[0]?.cnt ?? 0),
      },
    };
  },
};
