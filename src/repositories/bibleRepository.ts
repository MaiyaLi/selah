import { dbManager } from '../database/db';
import {
  BookmarkInputSchema,
  CollectionInputSchema,
  type BookmarkInput,
  type CollectionInput,
} from '../schema/validation';
import type {
  BibleVerseItem,
  TranslationRecord,
  VerseBookmark,
  VerseCollection,
} from '../types/domain';
import { getNowIsoTimestamp } from '../utils/date';
import { generateUuid } from '../utils/id';

interface TranslationRow {
  code: string;
  name: string;
  language: string;
  license_type: TranslationRecord['licenseType'];
  is_offline_permitted: number;
  source_attribution: string;
  is_default: number;
  created_at: string;
}

interface CollectionRow {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  bookmark_count?: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface BookmarkRow {
  id: string;
  collection_id: string | null;
  collection_name?: string | null;
  reference_text: string;
  book: string;
  chapter: number;
  verse_start: number | null;
  verse_end: number | null;
  translation_code: string;
  verse_text: string | null;
  personal_note: string | null;
  linked_service_id: string | null;
  linked_service_title?: string | null;
  linked_service_date?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface VerseCacheRow {
  id: string;
  translation_code: string;
  reference_key: string;
  book: string;
  chapter: number;
  verse_start: number | null;
  verse_end: number | null;
  verse_text: string;
  verses_json: string | null;
  source_attribution: string;
  cached_at: string;
}

export interface CachedChapterEntry {
  translationCode: string;
  book: string;
  chapter: number;
  verses: BibleVerseItem[];
  sourceAttribution: string;
  cachedAt: string;
}

function mapTranslation(row: TranslationRow): TranslationRecord {
  return {
    code: row.code,
    name: row.name,
    language: row.language,
    licenseType: row.license_type,
    isOfflinePermitted: Number(row.is_offline_permitted) === 1,
    sourceAttribution: row.source_attribution,
    isDefault: Number(row.is_default) === 1,
    createdAt: row.created_at,
  };
}

function mapCollection(row: CollectionRow): VerseCollection {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    sortOrder: Number(row.sort_order),
    bookmarkCount: Number(row.bookmark_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function mapBookmark(row: BookmarkRow): VerseBookmark {
  return {
    id: row.id,
    collectionId: row.collection_id,
    collectionName: row.collection_name ?? null,
    referenceText: row.reference_text,
    book: row.book,
    chapter: Number(row.chapter),
    verseStart: row.verse_start !== null ? Number(row.verse_start) : null,
    verseEnd: row.verse_end !== null ? Number(row.verse_end) : null,
    translationCode: row.translation_code,
    verseText: row.verse_text,
    personalNote: row.personal_note,
    linkedServiceId: row.linked_service_id,
    linkedServiceTitle: row.linked_service_title ?? null,
    linkedServiceDate: row.linked_service_date ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export class DuplicateBookmarkError extends Error {
  readonly existingBookmark: VerseBookmark;

  constructor(existingBookmark: VerseBookmark) {
    super(
      `${existingBookmark.referenceText} (${existingBookmark.translationCode}) is already bookmarked.`,
    );
    this.name = 'DuplicateBookmarkError';
    this.existingBookmark = existingBookmark;
  }
}

export const bibleRepository = {
  async listTranslations(): Promise<TranslationRecord[]> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<TranslationRow>(
      'SELECT * FROM translations ORDER BY is_offline_permitted DESC, code ASC;',
    );
    return rows.map(mapTranslation);
  },

  async getTranslation(code: string): Promise<TranslationRecord | null> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<TranslationRow>(
      'SELECT * FROM translations WHERE code = ? LIMIT 1;',
      [code.toUpperCase()],
    );
    return rows.length > 0 ? mapTranslation(rows[0]) : null;
  },

  async getCachedChapter(
    translationCode: string,
    book: string,
    chapter: number,
  ): Promise<CachedChapterEntry | null> {
    const driver = await dbManager.getDriver();
    const referenceKey = `${book} ${chapter}`;
    const rows = await driver.query<VerseCacheRow>(
      `SELECT * FROM verse_cache
       WHERE translation_code = ? AND reference_key = ?
       LIMIT 1;`,
      [translationCode.toUpperCase(), referenceKey],
    );
    if (rows.length === 0) return null;
    const row = rows[0];
    if (!row.verses_json) return null;

    try {
      const parsed = JSON.parse(row.verses_json) as BibleVerseItem[];
      if (!Array.isArray(parsed) || parsed.length === 0) return null;
      return {
        translationCode: row.translation_code,
        book: row.book,
        chapter: Number(row.chapter),
        verses: parsed,
        sourceAttribution: row.source_attribution,
        cachedAt: row.cached_at,
      };
    } catch {
      return null;
    }
  },

  async saveCachedChapter(params: {
    translationCode: string;
    book: string;
    chapter: number;
    verses: BibleVerseItem[];
    fullText: string;
    sourceAttribution: string;
  }): Promise<void> {
    const driver = await dbManager.getDriver();
    const translation = await this.getTranslation(params.translationCode);
    if (!translation || !translation.isOfflinePermitted) {
      return;
    }

    const referenceKey = `${params.book} ${params.chapter}`;
    const now = getNowIsoTimestamp();
    const verseStart = params.verses[0]?.verse ?? null;
    const verseEnd = params.verses[params.verses.length - 1]?.verse ?? null;

    await driver.run(
      `INSERT INTO verse_cache
        (id, translation_code, reference_key, book, chapter, verse_start, verse_end, verse_text, verses_json, source_attribution, cached_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(translation_code, reference_key) DO UPDATE SET
         verse_start = excluded.verse_start,
         verse_end = excluded.verse_end,
         verse_text = excluded.verse_text,
         verses_json = excluded.verses_json,
         source_attribution = excluded.source_attribution,
         cached_at = excluded.cached_at;`,
      [
        generateUuid(),
        params.translationCode.toUpperCase(),
        referenceKey,
        params.book,
        params.chapter,
        verseStart,
        verseEnd,
        params.fullText,
        JSON.stringify(params.verses),
        params.sourceAttribution,
        now,
      ],
    );
  },

  async listCollections(): Promise<VerseCollection[]> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<CollectionRow>(`
      SELECT
        c.*,
        COUNT(b.id) AS bookmark_count
      FROM verse_collections c
      LEFT JOIN verse_bookmarks b
        ON b.collection_id = c.id
        AND b.deleted_at IS NULL
      WHERE c.deleted_at IS NULL
      GROUP BY c.id
      ORDER BY c.sort_order ASC, c.name COLLATE NOCASE ASC;
    `);
    return rows.map(mapCollection);
  },

  async createCollection(rawInput: CollectionInput): Promise<VerseCollection> {
    const parsed = CollectionInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    const id = generateUuid();

    const maxRows = await driver.query<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM verse_collections WHERE deleted_at IS NULL;',
    );
    const nextOrder = Number(maxRows[0]?.max_order ?? -1) + 1;

    await driver.run(
      `INSERT INTO verse_collections (id, name, description, sort_order, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL);`,
      [id, parsed.name.trim(), parsed.description?.trim() || null, nextOrder, now, now],
    );

    const rows = await driver.query<CollectionRow>(
      'SELECT * FROM verse_collections WHERE id = ? LIMIT 1;',
      [id],
    );
    return mapCollection(rows[0]);
  },

  async updateCollection(id: string, rawInput: CollectionInput): Promise<void> {
    const parsed = CollectionInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    await driver.run(
      'UPDATE verse_collections SET name = ?, description = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL;',
      [parsed.name.trim(), parsed.description?.trim() || null, getNowIsoTimestamp(), id],
    );
  },

  async deleteCollection(id: string): Promise<void> {
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.transaction(async () => {
      await driver.run(
        'UPDATE verse_bookmarks SET collection_id = NULL, updated_at = ? WHERE collection_id = ?;',
        [now, id],
      );
      await driver.run(
        'UPDATE verse_collections SET deleted_at = ?, updated_at = ? WHERE id = ?;',
        [now, now, id],
      );
    });
  },

  async findDuplicateBookmark(
    referenceText: string,
    translationCode: string,
  ): Promise<VerseBookmark | null> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<BookmarkRow>(
      `SELECT
        b.*,
        c.name AS collection_name,
        s.title AS linked_service_title,
        s.service_date AS linked_service_date
       FROM verse_bookmarks b
       LEFT JOIN verse_collections c ON c.id = b.collection_id AND c.deleted_at IS NULL
       LEFT JOIN services s ON s.id = b.linked_service_id AND s.deleted_at IS NULL
       WHERE LOWER(b.reference_text) = LOWER(?)
         AND UPPER(b.translation_code) = UPPER(?)
         AND b.deleted_at IS NULL
       LIMIT 1;`,
      [referenceText.trim(), translationCode.trim()],
    );
    return rows.length > 0 ? mapBookmark(rows[0]) : null;
  },

  async listBookmarks(collectionId?: string | null, limit?: number): Promise<VerseBookmark[]> {
    const driver = await dbManager.getDriver();
    const conditions = ['b.deleted_at IS NULL'];
    const params: (string | number)[] = [];

    if (collectionId) {
      conditions.push('b.collection_id = ?');
      params.push(collectionId);
    }

    let limitClause = '';
    if (typeof limit === 'number' && limit > 0) {
      limitClause = ' LIMIT ?';
      params.push(limit);
    }

    const rows = await driver.query<BookmarkRow>(
      `SELECT
        b.*,
        c.name AS collection_name,
        s.title AS linked_service_title,
        s.service_date AS linked_service_date
       FROM verse_bookmarks b
       LEFT JOIN verse_collections c ON c.id = b.collection_id AND c.deleted_at IS NULL
       LEFT JOIN services s ON s.id = b.linked_service_id AND s.deleted_at IS NULL
       WHERE ${conditions.join(' AND ')}
       ORDER BY b.created_at DESC${limitClause};`,
      params,
    );
    return rows.map(mapBookmark);
  },

  async createBookmark(
    rawInput: BookmarkInput,
    options: { allowDuplicate?: boolean } = {},
  ): Promise<VerseBookmark> {
    const parsed = BookmarkInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();

    if (!options.allowDuplicate) {
      const existing = await this.findDuplicateBookmark(
        parsed.referenceText,
        parsed.translationCode,
      );
      if (existing) {
        throw new DuplicateBookmarkError(existing);
      }
    }

    const now = getNowIsoTimestamp();
    const id = generateUuid();

    await driver.run(
      `INSERT INTO verse_bookmarks
        (id, collection_id, reference_text, book, chapter, verse_start, verse_end, translation_code, verse_text, personal_note, linked_service_id, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL);`,
      [
        id,
        parsed.collectionId || null,
        parsed.referenceText.trim(),
        parsed.book.trim(),
        parsed.chapter,
        parsed.verseStart ?? null,
        parsed.verseEnd ?? null,
        parsed.translationCode.trim().toUpperCase(),
        parsed.verseText?.trim() || null,
        parsed.personalNote?.trim() || null,
        parsed.linkedServiceId || null,
        now,
        now,
      ],
    );

    const rows = await driver.query<BookmarkRow>(
      `SELECT
        b.*,
        c.name AS collection_name,
        s.title AS linked_service_title,
        s.service_date AS linked_service_date
       FROM verse_bookmarks b
       LEFT JOIN verse_collections c ON c.id = b.collection_id AND c.deleted_at IS NULL
       LEFT JOIN services s ON s.id = b.linked_service_id AND s.deleted_at IS NULL
       WHERE b.id = ? LIMIT 1;`,
      [id],
    );
    return mapBookmark(rows[0]);
  },

  async updateBookmark(
    id: string,
    patch: {
      collectionId?: string | null;
      verseText?: string | null;
      personalNote?: string | null;
      linkedServiceId?: string | null;
    },
  ): Promise<void> {
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.run(
      `UPDATE verse_bookmarks
       SET collection_id = ?,
           verse_text = ?,
           personal_note = ?,
           linked_service_id = ?,
           updated_at = ?
       WHERE id = ? AND deleted_at IS NULL;`,
      [
        patch.collectionId ?? null,
        patch.verseText?.trim() || null,
        patch.personalNote?.trim() || null,
        patch.linkedServiceId ?? null,
        now,
        id,
      ],
    );
  },

  async deleteBookmark(id: string): Promise<void> {
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.run(
      'UPDATE verse_bookmarks SET deleted_at = ?, updated_at = ? WHERE id = ?;',
      [now, now, id],
    );
  },
};
