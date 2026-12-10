import { dbManager } from '../database/db';
import { SlideDetailsInputSchema, type SlideDetailsInput } from '../schema/validation';
import { filesystemService } from '../services/files/filesystemService';
import type { OcrRecognitionOutcome } from '../services/ocr/ocrService';
import type { OcrStatus, SlideRecord } from '../types/domain';
import { getNowIsoTimestamp } from '../utils/date';
import { generateUuid } from '../utils/id';

interface SlideRow {
  id: string;
  service_id: string;
  lesson_id: string | null;
  file_path: string;
  thumbnail_path: string | null;
  mime_type: string | null;
  file_size: number | null;
  content_hash: string | null;
  caption: string | null;
  ocr_text: string | null;
  ocr_raw_text: string | null;
  is_ocr_edited: number | null;
  ocr_status: OcrStatus;
  ocr_error: string | null;
  ocr_updated_at: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CreateSlideDraftInput {
  bytes: Uint8Array;
  mimeType: string;
  contentHash: string;
  caption?: string | null;
}

export interface CreateSlidesBatchResult {
  created: SlideRecord[];
  skippedDuplicateCount: number;
}

function mapSlideRow(row: SlideRow): SlideRecord {
  return {
    id: row.id,
    serviceId: row.service_id,
    lessonId: row.lesson_id,
    filePath: row.file_path,
    thumbnailPath: row.thumbnail_path,
    mimeType: row.mime_type || 'image/jpeg',
    fileSize: Number(row.file_size ?? 0),
    contentHash: row.content_hash,
    caption: row.caption,
    ocrText: row.ocr_text,
    ocrRawText: row.ocr_raw_text,
    isOcrEdited: Number(row.is_ocr_edited ?? 0) === 1,
    ocrStatus: row.ocr_status,
    ocrError: row.ocr_error,
    ocrUpdatedAt: row.ocr_updated_at,
    sortOrder: Number(row.sort_order),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const slideRepository = {
  async listByService(serviceId: string): Promise<SlideRecord[]> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<SlideRow>(
      `SELECT * FROM slides
       WHERE service_id = ?
       ORDER BY sort_order ASC, created_at ASC;`,
      [serviceId],
    );
    return rows.map(mapSlideRow);
  },

  async getById(id: string): Promise<SlideRecord | null> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<SlideRow>(
      'SELECT * FROM slides WHERE id = ? LIMIT 1;',
      [id],
    );
    return rows.length > 0 ? mapSlideRow(rows[0]) : null;
  },

  async getExistingContentHashes(serviceId: string): Promise<Set<string>> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<{ content_hash: string }>(
      'SELECT content_hash FROM slides WHERE service_id = ? AND content_hash IS NOT NULL;',
      [serviceId],
    );
    return new Set(rows.map((r) => r.content_hash));
  },

  async createSlidesBatch(
    serviceId: string,
    lessonId: string | null,
    drafts: CreateSlideDraftInput[],
  ): Promise<CreateSlidesBatchResult> {
    if (drafts.length === 0) {
      return { created: [], skippedDuplicateCount: 0 };
    }

    const driver = await dbManager.getDriver();
    const existingHashes = await this.getExistingContentHashes(serviceId);
    const seenInBatch = new Set<string>();

    const uniqueDrafts: CreateSlideDraftInput[] = [];
    let skippedDuplicateCount = 0;

    for (const draft of drafts) {
      if (
        existingHashes.has(draft.contentHash) ||
        seenInBatch.has(draft.contentHash)
      ) {
        skippedDuplicateCount += 1;
        continue;
      }
      seenInBatch.add(draft.contentHash);
      uniqueDrafts.push(draft);
    }

    if (uniqueDrafts.length === 0) {
      return { created: [], skippedDuplicateCount };
    }

    // Write binary image files to filesystem first; clean up if SQLite transaction fails
    const writtenFiles: Array<{
      draft: CreateSlideDraftInput;
      filePath: string;
      fileSize: number;
    }> = [];

    try {
      for (const draft of uniqueDrafts) {
        const saved = await filesystemService.saveSlideFile(
          serviceId,
          draft.bytes,
          draft.mimeType,
        );
        writtenFiles.push({
          draft,
          filePath: saved.filePath,
          fileSize: saved.fileSize,
        });
      }

      const createdIds: string[] = [];
      const now = getNowIsoTimestamp();

      await driver.transaction(async () => {
        const maxRows = await driver.query<{ max_order: number | null }>(
          lessonId
            ? 'SELECT MAX(sort_order) AS max_order FROM slides WHERE service_id = ? AND lesson_id = ?;'
            : 'SELECT MAX(sort_order) AS max_order FROM slides WHERE service_id = ? AND lesson_id IS NULL;',
          lessonId ? [serviceId, lessonId] : [serviceId],
        );
        let nextOrder = Number(maxRows[0]?.max_order ?? -1) + 1;

        for (const item of writtenFiles) {
          const id = generateUuid();
          const caption = item.draft.caption?.trim() || null;
          await driver.run(
            `INSERT INTO slides (
              id, service_id, lesson_id, file_path, thumbnail_path, mime_type,
              file_size, content_hash, caption, ocr_text, ocr_raw_text,
              is_ocr_edited, ocr_status, ocr_error, ocr_updated_at,
              sort_order, created_at, updated_at
            ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, NULL, NULL, 0, 'pending', NULL, NULL, ?, ?, ?);`,
            [
              id,
              serviceId,
              lessonId,
              item.filePath,
              item.draft.mimeType,
              item.fileSize,
              item.draft.contentHash,
              caption,
              nextOrder,
              now,
              now,
            ],
          );
          createdIds.push(id);
          nextOrder += 1;
        }
      });

      const created: SlideRecord[] = [];
      for (const id of createdIds) {
        const slide = await this.getById(id);
        if (slide) created.push(slide);
      }

      return { created, skippedDuplicateCount };
    } catch (err) {
      // Roll back filesystem writes if DB persistence failed
      for (const item of writtenFiles) {
        await filesystemService.deleteSlideFile(item.filePath);
      }
      throw err;
    }
  },

  async updateSlideDetails(
    id: string,
    rawInput: SlideDetailsInput,
  ): Promise<SlideRecord> {
    const parsed = SlideDetailsInputSchema.parse(rawInput);
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error('Slide could not be found.');
    }

    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();

    const nextCaption =
      parsed.caption !== undefined
        ? parsed.caption?.trim() || null
        : existing.caption;

    let nextOcrText = existing.ocrText;
    let nextIsEdited = existing.isOcrEdited;
    let nextStatus = existing.ocrStatus;
    let nextOcrUpdatedAt = existing.ocrUpdatedAt;

    if (parsed.ocrText !== undefined) {
      const incomingText = parsed.ocrText ?? '';
      nextOcrText = incomingText;
      const rawBaseline = existing.ocrRawText ?? '';

      if (existing.ocrRawText !== null) {
        nextIsEdited = incomingText !== rawBaseline;
      } else {
        nextIsEdited = incomingText.trim().length > 0;
      }

      if (
        (existing.ocrStatus === 'pending' || existing.ocrStatus === 'failed') &&
        incomingText.trim().length > 0
      ) {
        nextStatus = 'manual';
      }
      nextOcrUpdatedAt = now;
    }

    await driver.run(
      `UPDATE slides
       SET caption = ?,
           ocr_text = ?,
           is_ocr_edited = ?,
           ocr_status = ?,
           ocr_updated_at = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        nextCaption,
        nextOcrText,
        nextIsEdited ? 1 : 0,
        nextStatus,
        nextOcrUpdatedAt,
        now,
        id,
      ],
    );

    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('Updated slide could not be retrieved.');
    }
    return updated;
  },

  async markOcrProcessing(id: string): Promise<void> {
    const driver = await dbManager.getDriver();
    await driver.run(
      `UPDATE slides
       SET ocr_status = 'processing',
           ocr_error = NULL,
           updated_at = ?
       WHERE id = ?;`,
      [getNowIsoTimestamp(), id],
    );
  },

  async recordOcrOutcome(
    id: string,
    outcome: OcrRecognitionOutcome,
    options?: { allowOverwriteManual?: boolean },
  ): Promise<SlideRecord> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error('Slide could not be found.');
    }

    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();

    if (outcome.status === 'completed') {
      const shouldPreserveEdited =
        existing.isOcrEdited &&
        Boolean(existing.ocrText && existing.ocrText.trim().length > 0) &&
        !options?.allowOverwriteManual;

      await driver.run(
        `UPDATE slides
         SET ocr_raw_text = ?,
             ocr_text = ?,
             is_ocr_edited = ?,
             ocr_status = 'completed',
             ocr_error = NULL,
             ocr_updated_at = ?,
             updated_at = ?
         WHERE id = ?;`,
        [
          outcome.text,
          shouldPreserveEdited ? existing.ocrText : outcome.text,
          shouldPreserveEdited ? 1 : 0,
          now,
          now,
          id,
        ],
      );
    } else {
      await driver.run(
        `UPDATE slides
         SET ocr_status = 'failed',
             ocr_error = ?,
             ocr_updated_at = ?,
             updated_at = ?
         WHERE id = ?;`,
        [
          outcome.errorMessage || 'Unable to recognize text from this slide.',
          now,
          now,
          id,
        ],
      );
    }

    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('Updated slide could not be retrieved.');
    }
    return updated;
  },

  async restoreOriginalOcrText(id: string): Promise<SlideRecord> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error('Slide could not be found.');
    }
    if (existing.ocrRawText === null) {
      return existing;
    }

    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.run(
      `UPDATE slides
       SET ocr_text = ocr_raw_text,
           is_ocr_edited = 0,
           ocr_status = 'completed',
           ocr_error = NULL,
           updated_at = ?
       WHERE id = ?;`,
      [now, id],
    );

    const updated = await this.getById(id);
    if (!updated) {
      throw new Error('Restored slide could not be retrieved.');
    }
    return updated;
  },

  async reorderSlides(
    serviceId: string,
    lessonId: string | null,
    orderedSlideIds: string[],
  ): Promise<void> {
    const driver = await dbManager.getDriver();
    const now = getNowIsoTimestamp();
    await driver.transaction(async () => {
      for (let i = 0; i < orderedSlideIds.length; i += 1) {
        if (lessonId) {
          await driver.run(
            `UPDATE slides
             SET sort_order = ?, updated_at = ?
             WHERE id = ? AND service_id = ? AND lesson_id = ?;`,
            [i, now, orderedSlideIds[i], serviceId, lessonId],
          );
        } else {
          await driver.run(
            `UPDATE slides
             SET sort_order = ?, updated_at = ?
             WHERE id = ? AND service_id = ? AND lesson_id IS NULL;`,
            [i, now, orderedSlideIds[i], serviceId],
          );
        }
      }
    });
  },

  async deleteSlide(id: string): Promise<void> {
    const existing = await this.getById(id);
    if (!existing) return;

    const driver = await dbManager.getDriver();
    await driver.run('DELETE FROM slides WHERE id = ?;', [id]);

    await filesystemService.deleteSlideFile(existing.filePath);
    if (existing.thumbnailPath) {
      await filesystemService.deleteSlideFile(existing.thumbnailPath);
    }
  },

  async deleteSlidesForLesson(lessonId: string): Promise<void> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<{ file_path: string; thumbnail_path: string | null }>(
      'SELECT file_path, thumbnail_path FROM slides WHERE lesson_id = ?;',
      [lessonId],
    );

    await driver.run('DELETE FROM slides WHERE lesson_id = ?;', [lessonId]);

    for (const row of rows) {
      await filesystemService.deleteSlideFile(row.file_path);
      if (row.thumbnail_path) {
        await filesystemService.deleteSlideFile(row.thumbnail_path);
      }
    }
  },

  async deleteAllFilesForService(serviceId: string): Promise<void> {
    const driver = await dbManager.getDriver();
    const rows = await driver.query<{ file_path: string; thumbnail_path: string | null }>(
      'SELECT file_path, thumbnail_path FROM slides WHERE service_id = ?;',
      [serviceId],
    );

    for (const row of rows) {
      await filesystemService.deleteSlideFile(row.file_path);
      if (row.thumbnail_path) {
        await filesystemService.deleteSlideFile(row.thumbnail_path);
      }
    }

    await filesystemService.deleteServiceSlideDirectory(serviceId);
  },
};
