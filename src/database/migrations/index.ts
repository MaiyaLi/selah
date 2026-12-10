import type { IDatabaseDriver } from '../types';
import { migration001InitialSchema, type Migration } from './001_initial_schema';
import { migration002BibleRetrievalColumns } from './002_bible_retrieval_columns';
import { migration003SlidesOcrAndDedup } from './003_slides_ocr_and_dedup';
import { migration004TagalogAndOfflineBibles } from './004_tagalog_and_offline_bibles';

const MIGRATIONS: Migration[] = [
  migration001InitialSchema,
  migration002BibleRetrievalColumns,
  migration003SlidesOcrAndDedup,
  migration004TagalogAndOfflineBibles,
];

export async function runMigrations(driver: IDatabaseDriver): Promise<void> {
  await driver.execute(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await driver.query<{ id: string }>('SELECT id FROM _migrations;');
  const appliedIds = new Set(appliedRows.map((row) => row.id));

  for (const migration of MIGRATIONS) {
    if (appliedIds.has(migration.id)) {
      continue;
    }
    await driver.transaction(async () => {
      await migration.up(driver);
      await driver.run(
        'INSERT INTO _migrations (id, name, applied_at) VALUES (?, ?, ?);',
        [migration.id, migration.name, new Date().toISOString()],
      );
    });
  }
}
