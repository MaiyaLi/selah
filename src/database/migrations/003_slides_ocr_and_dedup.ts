import type { IDatabaseDriver } from '../types';
import type { Migration } from './001_initial_schema';

export const migration003SlidesOcrAndDedup: Migration = {
  id: '003_slides_ocr_and_dedup',
  name: 'Add original OCR preservation, edit tracking, error status, and content hash deduplication to slides',
  async up(driver: IDatabaseDriver) {
    const tableInfo = await driver.query<{ name: string }>(
      'PRAGMA table_info(slides);',
    );
    const existingColumns = new Set(tableInfo.map((col) => col.name));

    const columnsToAdd: Array<{ name: string; ddl: string }> = [
      { name: 'ocr_raw_text', ddl: 'ALTER TABLE slides ADD COLUMN ocr_raw_text TEXT;' },
      {
        name: 'is_ocr_edited',
        ddl: 'ALTER TABLE slides ADD COLUMN is_ocr_edited INTEGER NOT NULL DEFAULT 0;',
      },
      { name: 'ocr_error', ddl: 'ALTER TABLE slides ADD COLUMN ocr_error TEXT;' },
      { name: 'content_hash', ddl: 'ALTER TABLE slides ADD COLUMN content_hash TEXT;' },
    ];

    for (const col of columnsToAdd) {
      if (!existingColumns.has(col.name)) {
        await driver.execute(col.ddl);
      }
    }

    await driver.execute(
      'CREATE INDEX IF NOT EXISTS idx_slides_service_hash ON slides (service_id, content_hash);',
    );
  },
};
