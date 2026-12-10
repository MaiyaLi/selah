import type { IDatabaseDriver } from '../types';
import type { Migration } from './001_initial_schema';

async function getColumnNames(driver: IDatabaseDriver, table: string): Promise<Set<string>> {
  const rows = await driver.query<{ name: string }>(`PRAGMA table_info(${table});`);
  return new Set(rows.map((r) => String(r.name)));
}

export const migration002BibleRetrievalColumns: Migration = {
  id: '002_bible_retrieval_columns',
  name: 'Add source attribution and manual edit tracking to scriptures and structured verses_json to verse_cache',
  async up(driver: IDatabaseDriver): Promise<void> {
    const scriptureCols = await getColumnNames(driver, 'scriptures');
    if (!scriptureCols.has('source_attribution')) {
      await driver.execute('ALTER TABLE scriptures ADD COLUMN source_attribution TEXT;');
    }
    if (!scriptureCols.has('is_manually_edited')) {
      await driver.execute(
        'ALTER TABLE scriptures ADD COLUMN is_manually_edited INTEGER NOT NULL DEFAULT 0;',
      );
    }

    const cacheCols = await getColumnNames(driver, 'verse_cache');
    if (!cacheCols.has('verses_json')) {
      await driver.execute('ALTER TABLE verse_cache ADD COLUMN verses_json TEXT;');
    }

    await driver.execute(`
      CREATE INDEX IF NOT EXISTS idx_verse_cache_lookup
        ON verse_cache (translation_code, book, chapter);
    `);
  },
};
