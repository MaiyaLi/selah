import { dbManager } from '../database/db';
import {
  normalizeTextKey,
  PreacherInputSchema,
  type PreacherInput,
} from '../schema/validation';
import type { Preacher, PreacherWithCount } from '../types/domain';
import { getNowIsoTimestamp } from '../utils/date';
import { generateUuid } from '../utils/id';

interface PreacherRow {
  id: string;
  name: string;
  normalized_name: string;
  role_title: string | null;
  church_or_ministry: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  service_count?: number;
}

function mapPreacherRow(row: PreacherRow): Preacher {
  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    roleTitle: row.role_title,
    churchOrMinistry: row.church_or_ministry,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export class DuplicatePreacherError extends Error {
  readonly existingPreacher: Preacher;

  constructor(existingPreacher: Preacher) {
    super(`A preacher named "${existingPreacher.name}" already exists.`);
    this.name = 'DuplicatePreacherError';
    this.existingPreacher = existingPreacher;
  }
}

export const preacherRepository = {
  async list(): Promise<PreacherWithCount[]> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<PreacherRow>(`
      SELECT
        p.*,
        COUNT(s.id) AS service_count
      FROM preachers p
      LEFT JOIN services s
        ON s.preacher_id = p.id
        AND s.deleted_at IS NULL
      WHERE p.deleted_at IS NULL
      GROUP BY p.id
      ORDER BY p.name COLLATE NOCASE ASC;
    `);
    return rows.map((row) => ({
      ...mapPreacherRow(row),
      serviceCount: Number(row.service_count ?? 0),
    }));
  },

  async getById(id: string): Promise<Preacher | null> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<PreacherRow>(
      'SELECT * FROM preachers WHERE id = ? AND deleted_at IS NULL LIMIT 1;',
      [id],
    );
    return rows.length > 0 ? mapPreacherRow(rows[0]) : null;
  },

  async findByNormalizedName(name: string): Promise<Preacher | null> {
    const driver = await dbManager.getDriver();
    const normalized = normalizeTextKey(name);
    const rows = await driver.query<PreacherRow>(
      'SELECT * FROM preachers WHERE normalized_name = ? AND deleted_at IS NULL LIMIT 1;',
      [normalized],
    );
    return rows.length > 0 ? mapPreacherRow(rows[0]) : null;
  },

  async create(rawInput: PreacherInput): Promise<Preacher> {
    const parsed = PreacherInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    const normalized = normalizeTextKey(parsed.name);

    const existing = await this.findByNormalizedName(parsed.name);
    if (existing) {
      throw new DuplicatePreacherError(existing);
    }

    const now = getNowIsoTimestamp();
    const id = generateUuid();
    await driver.run(
      `INSERT INTO preachers
        (id, name, normalized_name, role_title, church_or_ministry, notes, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL);`,
      [
        id,
        parsed.name.trim(),
        normalized,
        parsed.roleTitle?.trim() || null,
        parsed.churchOrMinistry?.trim() || null,
        parsed.notes?.trim() || null,
        now,
        now,
      ],
    );

    const created = await this.getById(id);
    if (!created) {
      throw new Error('Failed to load newly created preacher record.');
    }
    return created;
  },

  async update(id: string, rawInput: PreacherInput): Promise<Preacher> {
    const parsed = PreacherInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    const normalized = normalizeTextKey(parsed.name);

    const duplicateRows = await driver.query<PreacherRow>(
      'SELECT * FROM preachers WHERE normalized_name = ? AND id != ? AND deleted_at IS NULL LIMIT 1;',
      [normalized, id],
    );
    if (duplicateRows.length > 0) {
      throw new DuplicatePreacherError(mapPreacherRow(duplicateRows[0]));
    }

    const now = getNowIsoTimestamp();
    await driver.run(
      `UPDATE preachers
       SET name = ?, normalized_name = ?, role_title = ?, church_or_ministry = ?, notes = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL;`,
      [
        parsed.name.trim(),
        normalized,
        parsed.roleTitle?.trim() || null,
        parsed.churchOrMinistry?.trim() || null,
        parsed.notes?.trim() || null,
        now,
        id,
      ],
    );

    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('Preacher record not found.');
    }
    return updated;
  },

  async softDelete(id: string): Promise<void> {
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.transaction(async () => {
      await driver.run(
        'UPDATE services SET preacher_id = NULL, updated_at = ? WHERE preacher_id = ? AND deleted_at IS NULL;',
        [now, id],
      );
      await driver.run(
        'UPDATE preachers SET deleted_at = ?, updated_at = ? WHERE id = ?;',
        [now, now, id],
      );
    });
  },
};
