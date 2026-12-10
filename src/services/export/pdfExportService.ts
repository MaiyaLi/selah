import { jsPDF } from 'jspdf';
import { sermonNotesRepository } from '../../repositories/sermonNotesRepository';
import { sermonScriptureRepository } from '../../repositories/sermonScriptureRepository';
import { serviceRepository } from '../../repositories/serviceRepository';
import { slideRepository } from '../../repositories/slideRepository';
import { filesystemService } from '../files/filesystemService';
import type {
  AdditionalNote,
  ServiceLesson,
  ServiceRecord,
  ServiceReflection,
  ServiceScripture,
  SlideRecord,
} from '../../types/domain';
import { formatServiceDate } from '../../utils/date';

export interface PdfExportOptions {
  includeOverviewNotes: boolean;
  includeMainPassage: boolean;
  includeAdditionalScriptures: boolean;
  includeLessons: boolean;
  includeAdditionalTeachings: boolean;
  includeReflections: boolean;
  includeSlideImages: boolean;
  includeSlideText: boolean;
}

export const DEFAULT_PDF_EXPORT_OPTIONS: PdfExportOptions = {
  includeOverviewNotes: true,
  includeMainPassage: true,
  includeAdditionalScriptures: true,
  includeLessons: true,
  includeAdditionalTeachings: true,
  includeReflections: true,
  includeSlideImages: true,
  includeSlideText: true,
};

export interface GeneratedPdfResult {
  bytes: Uint8Array;
  blob: Blob;
  fileName: string;
  pageCount: number;
}

interface PreparedPdfImage {
  dataUrl: string;
  format: 'JPEG' | 'PNG';
  widthPx: number;
  heightPx: number;
}

const PAGE_WIDTH = 210; // A4 mm
const PAGE_HEIGHT = 297; // A4 mm
const MARGIN_X = 18;
const MARGIN_TOP = 20;
const MARGIN_BOTTOM = 20;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const MAX_Y = PAGE_HEIGHT - MARGIN_BOTTOM;

function sanitizePdfText(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, ' - ')
    .replace(/\u2013/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u2022/g, '* ')
    .replace(/[^\x09\x0A\x20-\xFF]/g, '');
}

function slugifyTitle(title: string, date: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `selah-${base || 'sermon-notes'}-${date}.pdf`;
}

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    width: view.getUint32(16, false),
    height: view.getUint32(20, false),
  };
}

function parseJpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      const view = new DataView(bytes.buffer, bytes.byteOffset + offset + 5, 4);
      return {
        height: view.getUint16(0, false),
        width: view.getUint16(2, false),
      };
    }
    if (offset + 3 >= bytes.length) break;
    const segmentLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (segmentLen < 2) break;
    offset += 2 + segmentLen;
  }
  return null;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
}

async function prepareImageForPdf(
  filePath: string,
): Promise<PreparedPdfImage | null> {
  const file = await filesystemService.readSlideBytes(filePath);
  if (!file || file.bytes.byteLength === 0) return null;

  // In Browser / Capacitor WebView, decode through <img> + <canvas> so EXIF rotation
  // and any image format (WebP, PNG, JPEG) normalize cleanly without distortion.
  if (typeof document !== 'undefined' && typeof Image !== 'undefined') {
    const copy = new ArrayBuffer(file.bytes.byteLength);
    new Uint8Array(copy).set(file.bytes);
    const blob = new Blob([copy], { type: file.mimeType || 'image/jpeg' });
    const objectUrl = URL.createObjectURL(blob);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode slide image for PDF.'));
        el.src = objectUrl;
      });

      const rawWidth = img.naturalWidth || img.width;
      const rawHeight = img.naturalHeight || img.height;
      if (rawWidth <= 0 || rawHeight <= 0) return null;

      // Cap embedded pixel dimension at 1600px on longest side to keep PDF responsive
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(rawWidth, rawHeight));
      const targetW = Math.max(1, Math.round(rawWidth * scale));
      const targetH = Math.max(1, Math.round(rawHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      return {
        dataUrl: canvas.toDataURL('image/jpeg', 0.88),
        format: 'JPEG',
        widthPx: targetW,
        heightPx: targetH,
      };
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  // Fallback for non-DOM environments (e.g. headless verification scripts)
  const pngDims = parsePngDimensions(file.bytes);
  if (pngDims) {
    return {
      dataUrl: `data:image/png;base64,${uint8ToBase64(file.bytes)}`,
      format: 'PNG',
      widthPx: pngDims.width,
      heightPx: pngDims.height,
    };
  }
  const jpgDims = parseJpegDimensions(file.bytes);
  if (jpgDims) {
    return {
      dataUrl: `data:image/jpeg;base64,${uint8ToBase64(file.bytes)}`,
      format: 'JPEG',
      widthPx: jpgDims.width,
      heightPx: jpgDims.height,
    };
  }
  return null;
}

class PdfCursorWriter {
  readonly doc: jsPDF;
  y: number;

  constructor(title: string) {
    this.doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    this.doc.setProperties({
      title,
      creator: 'Selah Sermon Journal',
    });
    this.y = MARGIN_TOP;
  }

  ensureSpace(heightMm: number): void {
    if (this.y + heightMm > MAX_Y) {
      this.doc.addPage();
      this.y = MARGIN_TOP;
    }
  }

  addDivider(spacingBefore = 3, spacingAfter = 6): void {
    this.y += spacingBefore;
    this.ensureSpace(4);
    this.doc.setDrawColor(216, 208, 193);
    this.doc.setLineWidth(0.3);
    this.doc.line(MARGIN_X, this.y, PAGE_WIDTH - MARGIN_X, this.y);
    this.y += spacingAfter;
  }

  writeSectionHeading(text: string): void {
    this.ensureSpace(14);
    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(9.5);
    this.doc.setTextColor(107, 98, 87);
    this.doc.text(sanitizePdfText(text.toUpperCase()), MARGIN_X, this.y);
    this.y += 6.5;
  }

  writeWrappedText(
    text: string,
    opts: {
      font?: 'times' | 'helvetica';
      style?: 'normal' | 'bold' | 'italic';
      size?: number;
      lineHeight?: number;
      color?: [number, number, number];
      indentX?: number;
      paragraphGap?: number;
    } = {},
  ): void {
    const clean = sanitizePdfText(text).trim();
    if (!clean) return;

    const font = opts.font ?? 'helvetica';
    const style = opts.style ?? 'normal';
    const size = opts.size ?? 10.5;
    const lineHeight = opts.lineHeight ?? 5.4;
    const color = opts.color ?? [43, 39, 35];
    const indentX = opts.indentX ?? 0;
    const paragraphGap = opts.paragraphGap ?? 3;
    const maxW = CONTENT_WIDTH - indentX;

    this.doc.setFont(font, style);
    this.doc.setFontSize(size);
    this.doc.setTextColor(color[0], color[1], color[2]);

    const paragraphs = clean.split('\n');
    for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
      const para = paragraphs[pIdx].trim();
      if (!para) {
        this.y += lineHeight * 0.55;
        continue;
      }

      const lines = this.doc.splitTextToSize(para, maxW) as string[];
      for (const line of lines) {
        this.ensureSpace(lineHeight + 1);
        this.doc.text(line, MARGIN_X + indentX, this.y);
        this.y += lineHeight;
      }
      if (pIdx < paragraphs.length - 1) {
        this.y += 1.5;
      }
    }
    this.y += paragraphGap;
  }

  async writeSlideBlock(
    slide: SlideRecord,
    label: string,
    options: Pick<PdfExportOptions, 'includeSlideImages' | 'includeSlideText'>,
  ): Promise<void> {
    if (!options.includeSlideImages && !options.includeSlideText) return;

    const hasCaption = Boolean(slide.caption && slide.caption.trim());
    const hasOcr = Boolean(slide.ocrText && slide.ocrText.trim());

    this.ensureSpace(14);
    this.writeWrappedText(label, {
      font: 'helvetica',
      style: 'bold',
      size: 9,
      lineHeight: 4.5,
      color: [107, 98, 87],
      paragraphGap: 1.5,
    });

    if (hasCaption && slide.caption) {
      this.writeWrappedText(slide.caption, {
        font: 'times',
        style: 'bold',
        size: 11,
        lineHeight: 5.5,
        color: [43, 39, 35],
        paragraphGap: 2.5,
      });
    }

    if (options.includeSlideImages) {
      const prepared = await prepareImageForPdf(slide.filePath);
      if (prepared) {
        const maxImgW = CONTENT_WIDTH;
        const maxImgH = 92;
        const ratio = prepared.widthPx / prepared.heightPx;
        let renderW = maxImgW;
        let renderH = renderW / ratio;
        if (renderH > maxImgH) {
          renderH = maxImgH;
          renderW = renderH * ratio;
        }

        try {
          this.ensureSpace(renderH + 5);
          const offsetX = MARGIN_X + (CONTENT_WIDTH - renderW) / 2;
          this.doc.addImage(
            prepared.dataUrl,
            prepared.format,
            offsetX,
            this.y,
            renderW,
            renderH,
          );
          this.y += renderH + 4;
        } catch {
          this.writeWrappedText(
            '[Slide photograph could not be embedded due to unsupported or corrupted image data]',
            {
              font: 'helvetica',
              style: 'italic',
              size: 9,
              lineHeight: 4.5,
              color: [120, 110, 98],
              paragraphGap: 2.5,
            },
          );
        }
      } else {
        this.writeWrappedText(
          '[Slide photograph unavailable in local storage at export time]',
          {
            font: 'helvetica',
            style: 'italic',
            size: 9,
            lineHeight: 4.5,
            color: [120, 110, 98],
            paragraphGap: 2.5,
          },
        );
      }
    }

    if (options.includeSlideText && hasOcr && slide.ocrText) {
      this.writeWrappedText('Extracted Slide Text:', {
        font: 'helvetica',
        style: 'bold',
        size: 8.5,
        lineHeight: 4.2,
        color: [107, 98, 87],
        indentX: 2,
        paragraphGap: 1,
      });
      this.writeWrappedText(slide.ocrText, {
        font: 'helvetica',
        style: 'normal',
        size: 9.8,
        lineHeight: 4.9,
        color: [55, 50, 44],
        indentX: 2,
        paragraphGap: 4,
      });
    } else {
      this.y += 2;
    }
  }

  finalizeFooters(documentTitle: string): void {
    const totalPages = this.doc.getNumberOfPages();
    const safeTitle = sanitizePdfText(documentTitle).slice(0, 64);

    for (let page = 1; page <= totalPages; page += 1) {
      this.doc.setPage(page);
      this.doc.setDrawColor(225, 218, 205);
      this.doc.setLineWidth(0.25);
      this.doc.line(
        MARGIN_X,
        PAGE_HEIGHT - 13,
        PAGE_WIDTH - MARGIN_X,
        PAGE_HEIGHT - 13,
      );

      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(8.5);
      this.doc.setTextColor(125, 116, 104);
      this.doc.text(`Selah | ${safeTitle}`, MARGIN_X, PAGE_HEIGHT - 8.5);
      this.doc.text(
        `Page ${page} of ${totalPages}`,
        PAGE_WIDTH - MARGIN_X,
        PAGE_HEIGHT - 8.5,
        { align: 'right' },
      );
    }
  }
}

function writeScriptureBlock(
  writer: PdfCursorWriter,
  scripture: ServiceScripture,
  indentX = 0,
): void {
  const header = `${scripture.referenceText} (${scripture.translationCode})`;
  writer.writeWrappedText(header, {
    font: 'times',
    style: 'bold',
    size: 11.5,
    lineHeight: 5.5,
    color: [43, 39, 35],
    indentX,
    paragraphGap: 1.5,
  });

  if (scripture.verseText && scripture.verseText.trim()) {
    writer.writeWrappedText(scripture.verseText, {
      font: 'times',
      style: 'normal',
      size: 10.5,
      lineHeight: 5.4,
      color: [50, 45, 40],
      indentX,
      paragraphGap: 2,
    });
  }

  if (scripture.annotation && scripture.annotation.trim()) {
    writer.writeWrappedText(`Note: ${scripture.annotation}`, {
      font: 'helvetica',
      style: 'italic',
      size: 9.5,
      lineHeight: 4.8,
      color: [107, 98, 87],
      indentX,
      paragraphGap: 3,
    });
  } else {
    writer.y += 1.5;
  }
}

export interface SermonExportBundle {
  service: ServiceRecord;
  mainScripture: ServiceScripture | null;
  additionalScriptures: ServiceScripture[];
  lessons: ServiceLesson[];
  additionalNotes: AdditionalNote[];
  reflection: ServiceReflection | null;
  slides: SlideRecord[];
}

export async function generateSermonPdfFromBundle(
  bundle: SermonExportBundle,
  options: PdfExportOptions,
): Promise<GeneratedPdfResult> {
  const {
    service,
    mainScripture,
    additionalScriptures,
    lessons,
    additionalNotes,
    reflection,
    slides,
  } = bundle;

  const docTitle = service.title.trim() || 'Untitled Service Note';
  const writer = new PdfCursorWriter(docTitle);

  // Header metadata
  writer.writeWrappedText('SELAH SERMON JOURNAL', {
    font: 'helvetica',
    style: 'bold',
    size: 8.5,
    lineHeight: 4,
    color: [69, 89, 75],
    paragraphGap: 2,
  });

  writer.writeWrappedText(docTitle, {
    font: 'times',
    style: 'bold',
    size: 20,
    lineHeight: 8.5,
    color: [43, 39, 35],
    paragraphGap: 2.5,
  });

  const metaParts = [
    formatServiceDate(service.serviceDate),
    service.serviceType,
    service.preacherName
      ? service.preacherRole
        ? `${service.preacherName} (${service.preacherRole})`
        : service.preacherName
      : 'Preacher not specified',
    service.location || null,
    service.isDraft ? 'Draft' : null,
  ].filter(Boolean);

  writer.writeWrappedText(metaParts.join('  |  '), {
    font: 'helvetica',
    style: 'normal',
    size: 9.5,
    lineHeight: 4.8,
    color: [107, 98, 87],
    paragraphGap: 2,
  });

  writer.addDivider(2, 6);

  // 1. Overview & General Notes
  if (options.includeOverviewNotes && service.summaryNotes.trim()) {
    writer.writeSectionHeading('Overview & General Notes');
    writer.writeWrappedText(service.summaryNotes, {
      font: 'helvetica',
      size: 10.5,
      lineHeight: 5.4,
      paragraphGap: 5,
    });
  }

  // 2. Main Bible Passage
  if (options.includeMainPassage && mainScripture) {
    writer.writeSectionHeading('Main Bible Passage');
    writeScriptureBlock(writer, mainScripture);
    writer.y += 2;
  }

  // 3. Additional Bible References
  if (options.includeAdditionalScriptures && additionalScriptures.length > 0) {
    writer.writeSectionHeading(
      `Additional Bible References (${additionalScriptures.length})`,
    );
    for (const sc of additionalScriptures) {
      writeScriptureBlock(writer, sc);
    }
    writer.y += 2;
  }

  // 4. Individual Sermon Lessons
  if (options.includeLessons && lessons.length > 0) {
    writer.writeSectionHeading(`Sermon Lessons (${lessons.length})`);
    for (let idx = 0; idx < lessons.length; idx += 1) {
      const lesson = lessons[idx];
      const lessonHeading = `${idx + 1}. ${lesson.title.trim() || `Lesson ${idx + 1}`}`;
      writer.ensureSpace(12);
      writer.writeWrappedText(lessonHeading, {
        font: 'times',
        style: 'bold',
        size: 13,
        lineHeight: 6,
        color: [43, 39, 35],
        paragraphGap: 2,
      });

      if (lesson.explanation.trim()) {
        writer.writeWrappedText(lesson.explanation, {
          font: 'helvetica',
          size: 10.5,
          lineHeight: 5.4,
          paragraphGap: 3,
        });
      }

      if (lesson.scriptures.length > 0) {
        for (const sc of lesson.scriptures) {
          writeScriptureBlock(writer, sc, 4);
        }
      }

      if (lesson.notes && lesson.notes.trim()) {
        writer.writeWrappedText(`Additional notes: ${lesson.notes}`, {
          font: 'helvetica',
          style: 'italic',
          size: 9.5,
          lineHeight: 4.8,
          color: [107, 98, 87],
          indentX: 2,
          paragraphGap: 3,
        });
      }

      const lessonSlides = slides.filter((s) => s.lessonId === lesson.id);
      if (
        lessonSlides.length > 0 &&
        (options.includeSlideImages || options.includeSlideText)
      ) {
        for (let sIdx = 0; sIdx < lessonSlides.length; sIdx += 1) {
          await writer.writeSlideBlock(
            lessonSlides[sIdx],
            `Lesson ${idx + 1} · Slide ${sIdx + 1} of ${lessonSlides.length}`,
            {
              includeSlideImages: options.includeSlideImages,
              includeSlideText: options.includeSlideText,
            },
          );
        }
      }

      writer.y += 3;
    }
  }

  // 5. Additional Teachings
  if (options.includeAdditionalTeachings && additionalNotes.length > 0) {
    writer.writeSectionHeading(`Additional Teachings (${additionalNotes.length})`);
    for (const note of additionalNotes) {
      const catLabel =
        note.category === 'Custom' && note.customCategory
          ? note.customCategory
          : note.category;
      writer.ensureSpace(12);
      writer.writeWrappedText(catLabel.toUpperCase(), {
        font: 'helvetica',
        style: 'bold',
        size: 8.5,
        lineHeight: 4,
        color: [107, 98, 87],
        paragraphGap: 1,
      });
      writer.writeWrappedText(note.title.trim() || 'Untitled Teaching', {
        font: 'times',
        style: 'bold',
        size: 11.5,
        lineHeight: 5.5,
        paragraphGap: 1.5,
      });
      if (note.content.trim()) {
        writer.writeWrappedText(note.content, {
          font: 'helvetica',
          size: 10.2,
          lineHeight: 5.2,
          paragraphGap: 4,
        });
      }
    }
  }

  // 6. Service-level Presentation Slides
  const serviceSlides = slides.filter((s) => s.lessonId === null);
  if (
    serviceSlides.length > 0 &&
    (options.includeSlideImages || options.includeSlideText)
  ) {
    writer.writeSectionHeading(`Presentation Slides (${serviceSlides.length})`);
    for (let idx = 0; idx < serviceSlides.length; idx += 1) {
      await writer.writeSlideBlock(
        serviceSlides[idx],
        `Slide ${idx + 1} of ${serviceSlides.length}`,
        {
          includeSlideImages: options.includeSlideImages,
          includeSlideText: options.includeSlideText,
        },
      );
    }
  }

  // 7. Personal Reflections
  if (options.includeReflections && reflection) {
    const reflectionEntries = [
      { label: 'What did I learn?', value: reflection.whatLearned },
      { label: 'What stood out to me?', value: reflection.whatStoodOut },
      { label: 'How can I apply this lesson?', value: reflection.howToApply },
      { label: 'What questions do I still have?', value: reflection.questions },
      { label: 'Personal prayer notes', value: reflection.prayerNotes },
    ].filter((item) => item.value.trim().length > 0);

    if (reflectionEntries.length > 0) {
      writer.addDivider(2, 6);
      writer.writeSectionHeading('Personal Reflections');
      for (const item of reflectionEntries) {
        writer.ensureSpace(12);
        writer.writeWrappedText(item.label, {
          font: 'helvetica',
          style: 'bold',
          size: 9.8,
          lineHeight: 4.8,
          color: [69, 89, 75],
          paragraphGap: 1,
        });
        writer.writeWrappedText(item.value, {
          font: 'helvetica',
          size: 10.2,
          lineHeight: 5.2,
          paragraphGap: 3.5,
        });
      }
    }
  }

  writer.finalizeFooters(docTitle);

  const arrayBuffer = writer.doc.output('arraybuffer');
  const bytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([arrayBuffer], { type: 'application/pdf' });

  return {
    bytes,
    blob,
    fileName: slugifyTitle(docTitle, service.serviceDate),
    pageCount: writer.doc.getNumberOfPages(),
  };
}

export const pdfExportService = {
  async exportSermon(
    serviceId: string,
    options: PdfExportOptions = DEFAULT_PDF_EXPORT_OPTIONS,
  ): Promise<GeneratedPdfResult> {
    const [service, scripturesRes, lessons, additionalNotes, reflection, slides] =
      await Promise.all([
        serviceRepository.getById(serviceId),
        sermonScriptureRepository.listByService(serviceId),
        sermonScriptureRepository.listLessonsByService(serviceId),
        sermonNotesRepository.listAdditionalNotes(serviceId),
        sermonNotesRepository.getReflection(serviceId),
        slideRepository.listByService(serviceId),
      ]);

    if (!service) {
      throw new Error('The sermon record could not be found for PDF export.');
    }

    return generateSermonPdfFromBundle(
      {
        service,
        mainScripture: scripturesRes.mainScripture,
        additionalScriptures: scripturesRes.additionalScriptures,
        lessons,
        additionalNotes,
        reflection,
        slides,
      },
      options,
    );
  },
};
