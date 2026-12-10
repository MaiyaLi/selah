import { dbManager } from '../database/db';
import type { SqlParam } from '../database/types';
import { ServiceInputSchema, type ServiceInput } from '../schema/validation';
import type { ServiceFilters, ServiceRecord, ServiceType } from '../types/domain';
import { getNowIsoTimestamp } from '../utils/date';
import { generateUuid } from '../utils/id';
import { slideRepository } from './slideRepository';

interface ServiceRow {
  id: string;
  title: string;
  service_date: string;
  service_type: ServiceType;
  preacher_id: string | null;
  preacher_name?: string | null;
  preacher_role?: string | null;
  location: string | null;
  summary_notes: string;
  is_draft: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

function mapServiceRow(row: ServiceRow): ServiceRecord {
  return {
    id: row.id,
    title: row.title,
    serviceDate: row.service_date,
    serviceType: row.service_type,
    preacherId: row.preacher_id,
    preacherName: row.preacher_name ?? null,
    preacherRole: row.preacher_role ?? null,
    location: row.location,
    summaryNotes: row.summary_notes,
    isDraft: Number(row.is_draft) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export const serviceRepository = {
  async list(filters: ServiceFilters = {}): Promise<ServiceRecord[]> {
    const driver = await dbManager.getDriver();
    const conditions: string[] = ['s.deleted_at IS NULL'];
    const params: SqlParam[] = [];

    if (filters.draftFilter === 'saved') {
      conditions.push('s.is_draft = 0');
    } else if (filters.draftFilter === 'drafts') {
      conditions.push('s.is_draft = 1');
    }

    if (filters.serviceType && filters.serviceType !== 'ALL') {
      conditions.push('s.service_type = ?');
      params.push(filters.serviceType);
    }

    if (filters.preacherId && filters.preacherId !== 'ALL') {
      conditions.push('s.preacher_id = ?');
      params.push(filters.preacherId);
    }

    if (filters.dateFrom) {
      conditions.push('s.service_date >= ?');
      params.push(filters.dateFrom);
    }

    if (filters.dateTo) {
      conditions.push('s.service_date <= ?');
      params.push(filters.dateTo);
    }

    if (filters.search && filters.search.trim().length > 0) {
      const term = `%${filters.search.trim().toLowerCase()}%`;
      conditions.push(`(
        LOWER(s.title) LIKE ?
        OR LOWER(COALESCE(s.location, "")) LIKE ?
        OR LOWER(s.summary_notes) LIKE ?
        OR LOWER(COALESCE(p.name, "")) LIKE ?
        OR s.service_date LIKE ?
        OR EXISTS (
          SELECT 1 FROM scriptures sc
          WHERE sc.service_id = s.id
            AND (LOWER(sc.reference_text) LIKE ? OR LOWER(COALESCE(sc.verse_text, "")) LIKE ? OR LOWER(COALESCE(sc.annotation, "")) LIKE ?)
        )
        OR EXISTS (
          SELECT 1 FROM lessons l
          WHERE l.service_id = s.id AND l.deleted_at IS NULL
            AND (LOWER(l.title) LIKE ? OR LOWER(l.explanation) LIKE ? OR LOWER(COALESCE(l.notes, "")) LIKE ?)
        )
        OR EXISTS (
          SELECT 1 FROM additional_notes an
          WHERE an.service_id = s.id AND an.deleted_at IS NULL
            AND (LOWER(COALESCE(an.title, "")) LIKE ? OR LOWER(an.content) LIKE ? OR LOWER(COALESCE(an.custom_category, "")) LIKE ?)
        )
        OR EXISTS (
          SELECT 1 FROM reflections r
          WHERE r.service_id = s.id
            AND (LOWER(r.what_learned) LIKE ? OR LOWER(r.what_stood_out) LIKE ? OR LOWER(r.how_to_apply) LIKE ? OR LOWER(r.questions) LIKE ? OR LOWER(r.prayer_notes) LIKE ?)
        )
        OR EXISTS (
          SELECT 1 FROM slides sl
          WHERE sl.service_id = s.id
            AND (LOWER(COALESCE(sl.caption, "")) LIKE ? OR LOWER(COALESCE(sl.ocr_text, "")) LIKE ?)
        )
      )`);
      params.push(
        term, term, term, term, term,
        term, term, term,
        term, term, term,
        term, term, term,
        term, term, term, term, term,
        term, term,
      );
    }

    const sortDirection = filters.sortOrder === 'asc' ? 'ASC' : 'DESC';

    const rows = await driver.query<ServiceRow>(
      `SELECT
        s.*,
        p.name AS preacher_name,
        p.role_title AS preacher_role
       FROM services s
       LEFT JOIN preachers p ON p.id = s.preacher_id AND p.deleted_at IS NULL
       WHERE ${conditions.join(' AND ')}
       ORDER BY s.service_date ${sortDirection}, s.updated_at ${sortDirection};`,
      params,
    );

    return rows.map(mapServiceRow);
  },

  async getRecent(limit = 5): Promise<ServiceRecord[]> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<ServiceRow>(
      `SELECT
        s.*,
        p.name AS preacher_name,
        p.role_title AS preacher_role
       FROM services s
       LEFT JOIN preachers p ON p.id = s.preacher_id AND p.deleted_at IS NULL
       WHERE s.deleted_at IS NULL AND s.is_draft = 0
       ORDER BY s.service_date DESC, s.updated_at DESC
       LIMIT ?;`,
      [limit],
    );
    return rows.map(mapServiceRow);
  },

  async getDrafts(limit = 5): Promise<ServiceRecord[]> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<ServiceRow>(
      `SELECT
        s.*,
        p.name AS preacher_name,
        p.role_title AS preacher_role
       FROM services s
       LEFT JOIN preachers p ON p.id = s.preacher_id AND p.deleted_at IS NULL
       WHERE s.deleted_at IS NULL AND s.is_draft = 1
       ORDER BY s.updated_at DESC
       LIMIT ?;`,
      [limit],
    );
    return rows.map(mapServiceRow);
  },

  async listDeleted(): Promise<ServiceRecord[]> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<ServiceRow>(
      `SELECT
        s.*,
        p.name AS preacher_name,
        p.role_title AS preacher_role
       FROM services s
       LEFT JOIN preachers p ON p.id = s.preacher_id
       WHERE s.deleted_at IS NOT NULL
       ORDER BY s.deleted_at DESC;`,
    );
    return rows.map(mapServiceRow);
  },

  async getById(id: string): Promise<ServiceRecord | null> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<ServiceRow>(
      `SELECT
        s.*,
        p.name AS preacher_name,
        p.role_title AS preacher_role
       FROM services s
       LEFT JOIN preachers p ON p.id = s.preacher_id AND p.deleted_at IS NULL
       WHERE s.id = ? AND s.deleted_at IS NULL
       LIMIT 1;`,
      [id],
    );
    return rows.length > 0 ? mapServiceRow(rows[0]) : null;
  },

  async create(rawInput: ServiceInput): Promise<ServiceRecord> {
    const parsed = ServiceInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    const id = generateUuid();
    const now = getNowIsoTimestamp();

    await driver.transaction(async () => {
      await driver.run(
        `INSERT INTO services
          (id, title, service_date, service_type, preacher_id, location, summary_notes, is_draft, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL);`,
        [
          id,
          parsed.title,
          parsed.serviceDate,
          parsed.serviceType,
          parsed.preacherId || null,
          parsed.location?.trim() || null,
          parsed.summaryNotes,
          parsed.isDraft ? 1 : 0,
          now,
          now,
        ],
      );
    });

    const created = await this.getById(id);
    if (!created) {
      throw new Error('Failed to retrieve created sermon record.');
    }
    return created;
  },

  async update(id: string, rawInput: ServiceInput): Promise<ServiceRecord> {
    const parsed = ServiceInputSchema.parse(rawInput);
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();

    await driver.transaction(async () => {
      const res = await driver.run(
        `UPDATE services
         SET title = ?,
             service_date = ?,
             service_type = ?,
             preacher_id = ?,
             location = ?,
             summary_notes = ?,
             is_draft = ?,
             updated_at = ?
         WHERE id = ? AND deleted_at IS NULL;`,
        [
          parsed.title,
          parsed.serviceDate,
          parsed.serviceType,
          parsed.preacherId || null,
          parsed.location?.trim() || null,
          parsed.summaryNotes,
          parsed.isDraft ? 1 : 0,
          now,
          id,
        ],
      );
      if (res.changes === 0) {
        throw new Error('Sermon record could not be found for update.');
      }
    });

    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('Updated sermon record could not be loaded.');
    }
    return updated;
  },

  async softDelete(id: string): Promise<void> {
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.run(
      'UPDATE services SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL;',
      [now, now, id],
    );
  },

  async restore(id: string): Promise<void> {
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.run(
      'UPDATE services SET deleted_at = NULL, updated_at = ? WHERE id = ?;',
      [now, id],
    );
  },

  async purgePermanently(id: string): Promise<void> {
    await slideRepository.deleteAllFilesForService(id);
    const driver = await dbManager.getDriver();
    await driver.run('DELETE FROM services WHERE id = ?;', [id]);
  },
};
