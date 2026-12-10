import { dbManager } from '../database/db';
import {
  LessonInputSchema,
  ScriptureInputSchema,
  type LessonInput,
  type ScriptureInput,
} from '../schema/validation';
import type { ServiceLesson, ServiceScripture } from '../types/domain';
import { getNowIsoTimestamp } from '../utils/date';
import { generateUuid } from '../utils/id';
import { slideRepository } from './slideRepository';

interface ScriptureRow {
  id: string;
  service_id: string;
  reference_text: string;
  book: string;
  chapter: number;
  verse_start: number | null;
  verse_end: number | null;
  translation_code: string;
  verse_text: string | null;
  annotation: string | null;
  source_attribution: string | null;
  is_manually_edited: number;
  is_main: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface LessonRow {
  id: string;
  service_id: string;
  title: string;
  explanation: string;
  notes: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface LessonScriptureJoinRow extends ScriptureRow {
  linked_lesson_id: string;
}

function mapScripture(row: ScriptureRow): ServiceScripture {
  return {
    id: row.id,
    serviceId: row.service_id,
    referenceText: row.reference_text,
    book: row.book,
    chapter: Number(row.chapter),
    verseStart: row.verse_start !== null ? Number(row.verse_start) : null,
    verseEnd: row.verse_end !== null ? Number(row.verse_end) : null,
    translationCode: row.translation_code,
    verseText: row.verse_text,
    annotation: row.annotation,
    sourceAttribution: row.source_attribution,
    isManuallyEdited: Number(row.is_manually_edited) === 1,
    isMain: Number(row.is_main) === 1,
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const sermonScriptureRepository = {
  async listByService(serviceId: string): Promise<{
    mainScripture: ServiceScripture | null;
    additionalScriptures: ServiceScripture[];
  }> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<ScriptureRow>(
      `SELECT * FROM scriptures
       WHERE service_id = ?
       ORDER BY is_main DESC, sort_order ASC, created_at ASC;`,
      [serviceId],
    );
    const mapped = rows.map(mapScripture);
    const mainScripture = mapped.find((s) => s.isMain) ?? null;
    const additionalScriptures = mapped.filter((s) => !s.isMain);
    return { mainScripture, additionalScriptures };
  },

  async upsertMainScripture(
    serviceId: string,
    rawInput: ScriptureInput,
  ): Promise<ServiceScripture> {
    const parsed = ScriptureInputSchema.parse({ ...rawInput, isMain: true });
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    let targetId = '';

    await driver.transaction(async () => {
      const existing = await driver.query<ScriptureRow>(
        'SELECT * FROM scriptures WHERE service_id = ? AND is_main = 1 LIMIT 1;',
        [serviceId],
      );

      if (existing.length > 0) {
        targetId = existing[0].id;
        await driver.run(
          `UPDATE scriptures
           SET reference_text = ?,
               book = ?,
               chapter = ?,
               verse_start = ?,
               verse_end = ?,
               translation_code = ?,
               verse_text = ?,
               annotation = ?,
               source_attribution = ?,
               is_manually_edited = ?,
               updated_at = ?
           WHERE id = ?;`,
          [
            parsed.referenceText,
            parsed.book,
            parsed.chapter,
            parsed.verseStart ?? null,
            parsed.verseEnd ?? null,
            parsed.translationCode.toUpperCase(),
            parsed.verseText ?? null,
            parsed.annotation ?? null,
            parsed.sourceAttribution ?? null,
            parsed.isManuallyEdited ? 1 : 0,
            now,
            targetId,
          ],
        );
      } else {
        targetId = generateUuid();
        await driver.run(
          `INSERT INTO scriptures
            (id, service_id, reference_text, book, chapter, verse_start, verse_end, translation_code, verse_text, annotation, source_attribution, is_manually_edited, is_main, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?);`,
          [
            targetId,
            serviceId,
            parsed.referenceText,
            parsed.book,
            parsed.chapter,
            parsed.verseStart ?? null,
            parsed.verseEnd ?? null,
            parsed.translationCode.toUpperCase(),
            parsed.verseText ?? null,
            parsed.annotation ?? null,
            parsed.sourceAttribution ?? null,
            parsed.isManuallyEdited ? 1 : 0,
            now,
            now,
          ],
        );
      }
    });

    const rows = await driver.query<ScriptureRow>(
      'SELECT * FROM scriptures WHERE id = ? LIMIT 1;',
      [targetId],
    );
    return mapScripture(rows[0]);
  },

  async addAdditionalScripture(
    serviceId: string,
    rawInput: ScriptureInput,
  ): Promise<ServiceScripture> {
    const parsed = ScriptureInputSchema.parse({ ...rawInput, isMain: false });
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    const id = generateUuid();

    const maxRows = await driver.query<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM scriptures WHERE service_id = ? AND is_main = 0;',
      [serviceId],
    );
    const nextOrder = Number(maxRows[0]?.max_order ?? -1) + 1;

    await driver.run(
      `INSERT INTO scriptures
        (id, service_id, reference_text, book, chapter, verse_start, verse_end, translation_code, verse_text, annotation, source_attribution, is_manually_edited, is_main, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?);`,
      [
        id,
        serviceId,
        parsed.referenceText,
        parsed.book,
        parsed.chapter,
        parsed.verseStart ?? null,
        parsed.verseEnd ?? null,
        parsed.translationCode.toUpperCase(),
        parsed.verseText ?? null,
        parsed.annotation ?? null,
        parsed.sourceAttribution ?? null,
        parsed.isManuallyEdited ? 1 : 0,
        nextOrder,
        now,
        now,
      ],
    );

    const rows = await driver.query<ScriptureRow>(
      'SELECT * FROM scriptures WHERE id = ? LIMIT 1;',
      [id],
    );
    return mapScripture(rows[0]);
  },

  async updateScripture(
    id: string,
    rawInput: ScriptureInput,
  ): Promise<ServiceScripture> {
    const parsed = ScriptureInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();

    await driver.run(
      `UPDATE scriptures
       SET reference_text = ?,
           book = ?,
           chapter = ?,
           verse_start = ?,
           verse_end = ?,
           translation_code = ?,
           verse_text = ?,
           annotation = ?,
           source_attribution = ?,
           is_manually_edited = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        parsed.referenceText,
        parsed.book,
        parsed.chapter,
        parsed.verseStart ?? null,
        parsed.verseEnd ?? null,
        parsed.translationCode.toUpperCase(),
        parsed.verseText ?? null,
        parsed.annotation ?? null,
        parsed.sourceAttribution ?? null,
        parsed.isManuallyEdited ? 1 : 0,
        now,
        id,
      ],
    );

    const rows = await driver.query<ScriptureRow>(
      'SELECT * FROM scriptures WHERE id = ? LIMIT 1;',
      [id],
    );
    return mapScripture(rows[0]);
  },

  async deleteScripture(id: string): Promise<void> {
    const driver = await dbManager.getDriver();
    await driver.run('DELETE FROM scriptures WHERE id = ?;', [id]);
  },

  async listLessonsByService(serviceId: string): Promise<ServiceLesson[]> {
    const driver = await dbManager.getDriver();
    const lessonRows = await driver.query<LessonRow>(
      `SELECT * FROM lessons
       WHERE service_id = ? AND deleted_at IS NULL
       ORDER BY sort_order ASC, created_at ASC;`,
      [serviceId],
    );
    if (lessonRows.length === 0) return [];

    const linkRows = await driver.query<LessonScriptureJoinRow>(
      `SELECT s.*, ls.lesson_id AS linked_lesson_id
       FROM lesson_scriptures ls
       INNER JOIN scriptures s ON s.id = ls.scripture_id
       WHERE s.service_id = ?
       ORDER BY ls.sort_order ASC, ls.created_at ASC;`,
      [serviceId],
    );

    const scripturesByLesson = new Map<string, ServiceScripture[]>();
    for (const row of linkRows) {
      const list = scripturesByLesson.get(row.linked_lesson_id) ?? [];
      list.push(mapScripture(row));
      scripturesByLesson.set(row.linked_lesson_id, list);
    }

    return lessonRows.map((row) => ({
      id: row.id,
      serviceId: row.service_id,
      title: row.title,
      explanation: row.explanation,
      notes: row.notes,
      sortOrder: Number(row.sort_order),
      scriptures: scripturesByLesson.get(row.id) ?? [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at,
    }));
  },

  async createLesson(serviceId: string, rawInput: LessonInput): Promise<ServiceLesson> {
    const parsed = LessonInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    const id = generateUuid();

    const maxRows = await driver.query<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM lessons WHERE service_id = ? AND deleted_at IS NULL;',
      [serviceId],
    );
    const nextOrder = Number(maxRows[0]?.max_order ?? -1) + 1;

    await driver.run(
      `INSERT INTO lessons
        (id, service_id, title, explanation, notes, sort_order, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL);`,
      [
        id,
        serviceId,
        parsed.title,
        parsed.explanation,
        parsed.notes ?? null,
        nextOrder,
        now,
        now,
      ],
    );

    return {
      id,
      serviceId,
      title: parsed.title,
      explanation: parsed.explanation,
      notes: parsed.notes ?? null,
      sortOrder: nextOrder,
      scriptures: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
  },

  async updateLesson(id: string, rawInput: LessonInput): Promise<void> {
    const parsed = LessonInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    await driver.run(
      `UPDATE lessons
       SET title = ?, explanation = ?, notes = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL;`,
      [parsed.title, parsed.explanation, parsed.notes ?? null, getNowIsoTimestamp(), id],
    );
  },

  async deleteLesson(id: string): Promise<void> {
    await slideRepository.deleteSlidesForLesson(id);
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.run('UPDATE lessons SET deleted_at = ?, updated_at = ? WHERE id = ?;', [
      now,
      now,
      id,
    ]);
  },

  async reorderLessons(serviceId: string, orderedLessonIds: string[]): Promise<void> {
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.transaction(async () => {
      for (let i = 0; i < orderedLessonIds.length; i += 1) {
        await driver.run(
          'UPDATE lessons SET sort_order = ?, updated_at = ? WHERE id = ? AND service_id = ? AND deleted_at IS NULL;',
          [i, now, orderedLessonIds[i], serviceId],
        );
      }
    });
  },

  async addScriptureToLesson(
    serviceId: string,
    lessonId: string,
    rawInput: ScriptureInput,
  ): Promise<ServiceScripture> {
    const driver = await dbManager.getDriver();
    let createdScriptureId = '';

    await driver.transaction(async () => {
      const parsed = ScriptureInputSchema.parse({ ...rawInput, isMain: false });
      const now = getNowIsoTimestamp();
      createdScriptureId = generateUuid();

      const maxScriptureOrder = await driver.query<{ max_order: number | null }>(
        'SELECT MAX(sort_order) AS max_order FROM scriptures WHERE service_id = ? AND is_main = 0;',
        [serviceId],
      );
      const nextScriptureOrder = Number(maxScriptureOrder[0]?.max_order ?? -1) + 1;

      await driver.run(
        `INSERT INTO scriptures
          (id, service_id, reference_text, book, chapter, verse_start, verse_end, translation_code, verse_text, annotation, source_attribution, is_manually_edited, is_main, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?);`,
        [
          createdScriptureId,
          serviceId,
          parsed.referenceText,
          parsed.book,
          parsed.chapter,
          parsed.verseStart ?? null,
          parsed.verseEnd ?? null,
          parsed.translationCode.toUpperCase(),
          parsed.verseText ?? null,
          parsed.annotation ?? null,
          parsed.sourceAttribution ?? null,
          parsed.isManuallyEdited ? 1 : 0,
          nextScriptureOrder,
          now,
          now,
        ],
      );

      const maxLinkOrder = await driver.query<{ max_order: number | null }>(
        'SELECT MAX(sort_order) AS max_order FROM lesson_scriptures WHERE lesson_id = ?;',
        [lessonId],
      );
      const nextLinkOrder = Number(maxLinkOrder[0]?.max_order ?? -1) + 1;

      await driver.run(
        `INSERT INTO lesson_scriptures (id, lesson_id, scripture_id, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?);`,
        [generateUuid(), lessonId, createdScriptureId, nextLinkOrder, now],
      );
    });

    const rows = await driver.query<ScriptureRow>(
      'SELECT * FROM scriptures WHERE id = ? LIMIT 1;',
      [createdScriptureId],
    );
    return mapScripture(rows[0]);
  },

  async removeScriptureFromLesson(lessonId: string, scriptureId: string): Promise<void> {
    const driver = await dbManager.getDriver();
    await driver.transaction(async () => {
      await driver.run(
        'DELETE FROM lesson_scriptures WHERE lesson_id = ? AND scripture_id = ?;',
        [lessonId, scriptureId],
      );
      await driver.run('DELETE FROM scriptures WHERE id = ? AND is_main = 0;', [
        scriptureId,
      ]);
    });
  },
};
