import type { IDatabaseDriver } from '../types';
import { generateUuid } from '../../utils/id';

export interface Migration {
  id: string;
  name: string;
  up(driver: IDatabaseDriver): Promise<void>;
}

export const migration001InitialSchema: Migration = {
  id: '001_initial_schema',
  name: 'Create initial 12 normalized Selah tables, indexes, preferences, and translation metadata',
  async up(driver: IDatabaseDriver): Promise<void> {
    await driver.execute(`
      CREATE TABLE IF NOT EXISTS preachers (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        normalized_name TEXT NOT NULL,
        role_title TEXT,
        church_or_ministry TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_preachers_normalized_active
        ON preachers (normalized_name)
        WHERE deleted_at IS NULL;

      CREATE TABLE IF NOT EXISTS services (
        id TEXT PRIMARY KEY NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        service_date TEXT NOT NULL,
        service_type TEXT NOT NULL CHECK (
          service_type IN ('Sunday Worship', 'Bible Study', 'Prayer Meeting', 'Special Service', 'Other')
        ),
        preacher_id TEXT REFERENCES preachers(id) ON DELETE SET NULL,
        location TEXT,
        summary_notes TEXT NOT NULL DEFAULT '',
        is_draft INTEGER NOT NULL DEFAULT 1 CHECK (is_draft IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_services_date ON services (service_date DESC);
      CREATE INDEX IF NOT EXISTS idx_services_preacher ON services (preacher_id);
      CREATE INDEX IF NOT EXISTS idx_services_type ON services (service_type);
      CREATE INDEX IF NOT EXISTS idx_services_draft_deleted ON services (is_draft, deleted_at);

      CREATE TABLE IF NOT EXISTS scriptures (
        id TEXT PRIMARY KEY NOT NULL,
        service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
        reference_text TEXT NOT NULL,
        book TEXT NOT NULL,
        chapter INTEGER NOT NULL,
        verse_start INTEGER,
        verse_end INTEGER,
        translation_code TEXT NOT NULL,
        verse_text TEXT,
        annotation TEXT,
        is_main INTEGER NOT NULL DEFAULT 0 CHECK (is_main IN (0, 1)),
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_scriptures_service ON scriptures (service_id, sort_order);

      CREATE TABLE IF NOT EXISTS lessons (
        id TEXT PRIMARY KEY NOT NULL,
        service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
        title TEXT NOT NULL DEFAULT '',
        explanation TEXT NOT NULL DEFAULT '',
        notes TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_lessons_service ON lessons (service_id, sort_order);

      CREATE TABLE IF NOT EXISTS lesson_scriptures (
        id TEXT PRIMARY KEY NOT NULL,
        lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        scripture_id TEXT NOT NULL REFERENCES scriptures(id) ON DELETE CASCADE,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        UNIQUE (lesson_id, scripture_id)
      );

      CREATE TABLE IF NOT EXISTS additional_notes (
        id TEXT PRIMARY KEY NOT NULL,
        service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
        category TEXT NOT NULL CHECK (
          category IN (
            'Definition',
            'Explanation',
            'Illustration',
            'Important quotation',
            'Historical context',
            'General teaching',
            'Personal observation',
            'Custom'
          )
        ),
        custom_category TEXT,
        title TEXT,
        content TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_additional_notes_service ON additional_notes (service_id, sort_order);

      CREATE TABLE IF NOT EXISTS slides (
        id TEXT PRIMARY KEY NOT NULL,
        service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
        lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
        file_path TEXT NOT NULL,
        thumbnail_path TEXT,
        mime_type TEXT,
        file_size INTEGER,
        caption TEXT,
        ocr_text TEXT,
        ocr_status TEXT NOT NULL DEFAULT 'pending' CHECK (
          ocr_status IN ('pending', 'processing', 'completed', 'failed', 'manual')
        ),
        ocr_updated_at TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_slides_service ON slides (service_id, sort_order);
      CREATE INDEX IF NOT EXISTS idx_slides_lesson ON slides (lesson_id);

      CREATE TABLE IF NOT EXISTS reflections (
        id TEXT PRIMARY KEY NOT NULL,
        service_id TEXT NOT NULL UNIQUE REFERENCES services(id) ON DELETE CASCADE,
        what_learned TEXT NOT NULL DEFAULT '',
        what_stood_out TEXT NOT NULL DEFAULT '',
        how_to_apply TEXT NOT NULL DEFAULT '',
        questions TEXT NOT NULL DEFAULT '',
        prayer_notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS translations (
        code TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        language TEXT NOT NULL DEFAULT 'en',
        license_type TEXT NOT NULL CHECK (
          license_type IN ('public_domain', 'licensed', 'copyrighted_reference_only')
        ),
        is_offline_permitted INTEGER NOT NULL DEFAULT 0 CHECK (is_offline_permitted IN (0, 1)),
        source_attribution TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS verse_cache (
        id TEXT PRIMARY KEY NOT NULL,
        translation_code TEXT NOT NULL REFERENCES translations(code) ON DELETE CASCADE,
        reference_key TEXT NOT NULL,
        book TEXT NOT NULL,
        chapter INTEGER NOT NULL,
        verse_start INTEGER,
        verse_end INTEGER,
        verse_text TEXT NOT NULL,
        source_attribution TEXT NOT NULL,
        cached_at TEXT NOT NULL,
        UNIQUE (translation_code, reference_key)
      );

      CREATE TABLE IF NOT EXISTS verse_collections (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE IF NOT EXISTS verse_bookmarks (
        id TEXT PRIMARY KEY NOT NULL,
        collection_id TEXT REFERENCES verse_collections(id) ON DELETE SET NULL,
        reference_text TEXT NOT NULL,
        book TEXT NOT NULL,
        chapter INTEGER NOT NULL,
        verse_start INTEGER,
        verse_end INTEGER,
        translation_code TEXT NOT NULL REFERENCES translations(code),
        verse_text TEXT,
        personal_note TEXT,
        linked_service_id TEXT REFERENCES services(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_bookmarks_collection ON verse_bookmarks (collection_id);
      CREATE INDEX IF NOT EXISTS idx_bookmarks_deleted ON verse_bookmarks (deleted_at);

      CREATE TABLE IF NOT EXISTS app_preferences (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    const now = new Date().toISOString();

    const translations = [
      {
        code: 'WEB',
        name: 'World English Bible',
        language: 'en',
        license_type: 'public_domain',
        is_offline_permitted: 1,
        source_attribution: 'Public Domain (Rainbow Missions)',
        is_default: 1,
      },
      {
        code: 'KJV',
        name: 'King James Version',
        language: 'en',
        license_type: 'public_domain',
        is_offline_permitted: 1,
        source_attribution: 'Public Domain',
        is_default: 0,
      },
      {
        code: 'ASV',
        name: 'American Standard Version (1901)',
        language: 'en',
        license_type: 'public_domain',
        is_offline_permitted: 1,
        source_attribution: 'Public Domain',
        is_default: 0,
      },
      {
        code: 'ESV',
        name: 'English Standard Version',
        language: 'en',
        license_type: 'copyrighted_reference_only',
        is_offline_permitted: 0,
        source_attribution: 'Crossway (Reference & manual entry only)',
        is_default: 0,
      },
      {
        code: 'NIV',
        name: 'New International Version',
        language: 'en',
        license_type: 'copyrighted_reference_only',
        is_offline_permitted: 0,
        source_attribution: 'Biblica (Reference & manual entry only)',
        is_default: 0,
      },
      {
        code: 'NKJV',
        name: 'New King James Version',
        language: 'en',
        license_type: 'copyrighted_reference_only',
        is_offline_permitted: 0,
        source_attribution: 'Thomas Nelson (Reference & manual entry only)',
        is_default: 0,
      },
    ];

    for (const t of translations) {
      await driver.run(
        `INSERT OR IGNORE INTO translations
          (code, name, language, license_type, is_offline_permitted, source_attribution, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.code,
          t.name,
          t.language,
          t.license_type,
          t.is_offline_permitted,
          t.source_attribution,
          t.is_default,
          now,
        ],
      );
    }

    const defaultCollections = [
      { name: 'Faith', description: 'Passages strengthening trust and assurance.' },
      { name: 'Wisdom', description: 'Proverbs, discernment, and godly counsel.' },
      { name: 'Love', description: 'Scriptures on God’s love and loving others.' },
      { name: 'Encouragement', description: 'Verses of comfort, peace, and endurance.' },
      { name: 'Prayer', description: 'Prayers, Psalms, and promises in petition.' },
      { name: 'Personal Favorites', description: 'Verses close to heart across studies.' },
    ];

    for (let i = 0; i < defaultCollections.length; i += 1) {
      const col = defaultCollections[i];
      await driver.run(
        `INSERT INTO verse_collections (id, name, description, sort_order, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        [generateUuid(), col.name, col.description, i, now, now],
      );
    }

    await driver.run(
      `INSERT OR IGNORE INTO app_preferences (key, value, updated_at) VALUES (?, ?, ?)`,
      ['theme', 'light', now],
    );
    await driver.run(
      `INSERT OR IGNORE INTO app_preferences (key, value, updated_at) VALUES (?, ?, ?)`,
      ['defaultTranslation', 'WEB', now],
    );

    // Optional FTS5 setup if supported by the SQLite binary
    if (await driver.supportsFts5()) {
      await driver.execute(`
        CREATE VIRTUAL TABLE IF NOT EXISTS services_fts USING fts5(
          service_id UNINDEXED,
          title,
          location,
          summary_notes
        );
      `);
    }
  },
};
