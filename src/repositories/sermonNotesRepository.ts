import { dbManager } from '../database/db';
import {
  AdditionalNoteInputSchema,
  ReflectionInputSchema,
  type AdditionalNoteInput,
  type ReflectionInput,
} from '../schema/validation';
import type {
  AdditionalNote,
  AdditionalNoteCategory,
  ServiceReflection,
} from '../types/domain';
import { getNowIsoTimestamp } from '../utils/date';
import { generateUuid } from '../utils/id';

interface AdditionalNoteRow {
  id: string;
  service_id: string;
  category: AdditionalNoteCategory;
  custom_category: string | null;
  title: string | null;
  content: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface ReflectionRow {
  id: string;
  service_id: string;
  what_learned: string;
  what_stood_out: string;
  how_to_apply: string;
  questions: string;
  prayer_notes: string;
  created_at: string;
  updated_at: string;
}

function mapAdditionalNote(row: AdditionalNoteRow): AdditionalNote {
  return {
    id: row.id,
    serviceId: row.service_id,
    category: row.category,
    customCategory: row.custom_category,
    title: row.title ?? '',
    content: row.content,
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function mapReflection(row: ReflectionRow): ServiceReflection {
  return {
    id: row.id,
    serviceId: row.service_id,
    whatLearned: row.what_learned,
    whatStoodOut: row.what_stood_out,
    howToApply: row.how_to_apply,
    questions: row.questions,
    prayerNotes: row.prayer_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const sermonNotesRepository = {
  async listAdditionalNotes(serviceId: string): Promise<AdditionalNote[]> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<AdditionalNoteRow>(
      `SELECT * FROM additional_notes
       WHERE service_id = ? AND deleted_at IS NULL
       ORDER BY sort_order ASC, created_at ASC;`,
      [serviceId],
    );
    return rows.map(mapAdditionalNote);
  },

  async createAdditionalNote(
    serviceId: string,
    rawInput: AdditionalNoteInput,
  ): Promise<AdditionalNote> {
    const parsed = AdditionalNoteInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    const id = generateUuid();

    const maxRows = await driver.query<{ max_order: number | null }>(
      'SELECT MAX(sort_order) AS max_order FROM additional_notes WHERE service_id = ? AND deleted_at IS NULL;',
      [serviceId],
    );
    const nextOrder = Number(maxRows[0]?.max_order ?? -1) + 1;

    await driver.run(
      `INSERT INTO additional_notes
        (id, service_id, category, custom_category, title, content, sort_order, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL);`,
      [
        id,
        serviceId,
        parsed.category,
        parsed.category === 'Custom' ? parsed.customCategory?.trim() || null : null,
        parsed.title,
        parsed.content,
        nextOrder,
        now,
        now,
      ],
    );

    const rows = await driver.query<AdditionalNoteRow>(
      'SELECT * FROM additional_notes WHERE id = ? LIMIT 1;',
      [id],
    );
    return mapAdditionalNote(rows[0]);
  },

  async updateAdditionalNote(
    id: string,
    rawInput: AdditionalNoteInput,
  ): Promise<void> {
    const parsed = AdditionalNoteInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    await driver.run(
      `UPDATE additional_notes
       SET category = ?,
           custom_category = ?,
           title = ?,
           content = ?,
           updated_at = ?
       WHERE id = ? AND deleted_at IS NULL;`,
      [
        parsed.category,
        parsed.category === 'Custom' ? parsed.customCategory?.trim() || null : null,
        parsed.title,
        parsed.content,
        getNowIsoTimestamp(),
        id,
      ],
    );
  },

  async deleteAdditionalNote(id: string): Promise<void> {
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.run(
      'UPDATE additional_notes SET deleted_at = ?, updated_at = ? WHERE id = ?;',
      [now, now, id],
    );
  },

  async getReflection(serviceId: string): Promise<ServiceReflection | null> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<ReflectionRow>(
      'SELECT * FROM reflections WHERE service_id = ? LIMIT 1;',
      [serviceId],
    );
    return rows.length > 0 ? mapReflection(rows[0]) : null;
  },

  async upsertReflection(
    serviceId: string,
    rawInput: ReflectionInput,
  ): Promise<ServiceReflection> {
    const parsed = ReflectionInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    const id = generateUuid();

    await driver.transaction(async () => {
      await driver.run(
        `INSERT INTO reflections
          (id, service_id, what_learned, what_stood_out, how_to_apply, questions, prayer_notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(service_id) DO UPDATE SET
           what_learned = excluded.what_learned,
           what_stood_out = excluded.what_stood_out,
           how_to_apply = excluded.how_to_apply,
           questions = excluded.questions,
           prayer_notes = excluded.prayer_notes,
           updated_at = excluded.updated_at;`,
        [
          id,
          serviceId,
          parsed.whatLearned,
          parsed.whatStoodOut,
          parsed.howToApply,
          parsed.questions,
          parsed.prayerNotes,
          now,
          now,
        ],
      );
    });

    const saved = await this.getReflection(serviceId);
    if (!saved) {
      throw new Error('Failed to load saved personal reflection.');
    }
    return saved;
  },
};
