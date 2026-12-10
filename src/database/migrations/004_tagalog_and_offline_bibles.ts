import type { IDatabaseDriver } from '../types';
import type { Migration } from './001_initial_schema';

export const migration004TagalogAndOfflineBibles: Migration = {
  id: '004_tagalog_and_offline_bibles',
  name: 'Add Tagalog (Ang Dating Biblia 1905) translation and mark bundled offline Bibles',
  async up(driver: IDatabaseDriver) {
    const now = new Date().toISOString();

    await driver.run(
      `INSERT OR IGNORE INTO translations
        (code, name, language, license_type, is_offline_permitted, source_attribution, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        'ADB',
        'Ang Dating Biblia (1905)',
        'Tagalog',
        'public_domain',
        1,
        'Public Domain · Tagalog · Bundled Offline',
        0,
        now,
      ],
    );

    const bundledAttributions: Array<[string, string]> = [
      ['WEB', 'Public Domain · Bundled Offline'],
      ['KJV', 'Public Domain · Bundled Offline'],
      ['ASV', 'Public Domain · Bundled Offline'],
    ];

    for (const [code, attribution] of bundledAttributions) {
      await driver.run(
        `UPDATE translations
         SET source_attribution = ?, is_offline_permitted = 1
         WHERE code = ?;`,
        [attribution, code],
      );
    }
  },
};
