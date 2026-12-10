import { bibleRepository } from '../../repositories/bibleRepository';
import type {
  BiblePassageResult,
  BibleVerseItem,
  TranslationRecord,
} from '../../types/domain';
import { findBibleBook, parseBibleReference } from '../../utils/bibleBooks';

const PROVIDER_BASE_URL = 'https://bible-api.com';
const SUPPORTED_PROVIDER_TRANSLATIONS = new Set(['WEB', 'KJV', 'ASV', 'ADB']);

type BundledBibleData = Record<string, Record<string, string[]>>;
const bundledBibleCache = new Map<string, BundledBibleData>();
const bundledBibleInFlight = new Map<string, Promise<BundledBibleData | null>>();

async function loadBundledBible(translationCode: string): Promise<BundledBibleData | null> {
  const code = translationCode.trim().toLowerCase();
  const existing = bundledBibleCache.get(code);
  if (existing) return existing;

  const inFlight = bundledBibleInFlight.get(code);
  if (inFlight) return inFlight;

  const promise = (async () => {
    try {
      const response = await fetch(`/bibles/${code}.json`);
      if (!response.ok) return null;
      const parsed = (await response.json()) as BundledBibleData;
      bundledBibleCache.set(code, parsed);
      return parsed;
    } catch {
      return null;
    } finally {
      bundledBibleInFlight.delete(code);
    }
  })();

  bundledBibleInFlight.set(code, promise);
  return promise;
}

interface BibleApiVerseJson {
  book_id: string;
  book_name: string;
  chapter: number;
  verse: number;
  text: string;
}

interface BibleApiResponseJson {
  reference?: string;
  verses?: BibleApiVerseJson[];
  text?: string;
  translation_id?: string;
  translation_name?: string;
  translation_note?: string;
  error?: string;
}

export class UnsupportedTranslationError extends Error {
  readonly translationCode: string;

  constructor(translationCode: string, translationName?: string) {
    const label = translationName ? `${translationName} (${translationCode})` : translationCode;
    super(
      `${label} is not available for automatic retrieval due to copyright licensing. You can still select ${translationCode} as a reference and enter verse text manually.`,
    );
    this.name = 'UnsupportedTranslationError';
    this.translationCode = translationCode;
  }
}

export class UnavailableReferenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnavailableReferenceError';
  }
}

export class BibleNetworkError extends Error {
  readonly isOffline: boolean;

  constructor(message: string, isOffline = false) {
    super(message);
    this.name = 'BibleNetworkError';
    this.isOffline = isOffline;
  }
}

function cleanVerseText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function formatPassagePlainText(verses: BibleVerseItem[]): string {
  return verses.map((v) => `[${v.verse}] ${v.text}`).join(' ');
}

function formatReferenceLabel(
  bookName: string,
  chapter: number,
  verseStart: number | null,
  verseEnd: number | null,
): string {
  let label = `${bookName} ${chapter}`;
  if (verseStart !== null) {
    label += `:${verseStart}`;
    if (verseEnd !== null && verseEnd !== verseStart) {
      label += `-${verseEnd}`;
    }
  }
  return label;
}

async function validatePermittedTranslation(
  translationCode: string,
): Promise<TranslationRecord> {
  const normalized = translationCode.trim().toUpperCase();
  const record = await bibleRepository.getTranslation(normalized);
  if (!record) {
    throw new UnsupportedTranslationError(normalized);
  }
  if (!record.isOfflinePermitted || !SUPPORTED_PROVIDER_TRANSLATIONS.has(normalized)) {
    throw new UnsupportedTranslationError(normalized, record.name);
  }
  return record;
}

export const bibleProviderService = {
  getProviderName(): string {
    return 'bible-api.com';
  },

  isTranslationAutomaticallyRetrievable(translationCode: string): boolean {
    return SUPPORTED_PROVIDER_TRANSLATIONS.has(translationCode.trim().toUpperCase());
  },

  async fetchChapter(params: {
    bookName: string;
    chapter: number;
    translationCode: string;
  }): Promise<BiblePassageResult> {
    const translation = await validatePermittedTranslation(params.translationCode);
    const bookMeta = findBibleBook(params.bookName);
    if (!bookMeta) {
      throw new UnavailableReferenceError(`Unknown Bible book "${params.bookName}".`);
    }
    if (!Number.isInteger(params.chapter) || params.chapter < 1 || params.chapter > bookMeta.chapters) {
      throw new UnavailableReferenceError(
        `${bookMeta.name} has ${bookMeta.chapters} ${bookMeta.chapters === 1 ? 'chapter' : 'chapters'}. Chapter ${params.chapter} does not exist.`,
      );
    }

    // 1. Check local SQLite verse_cache first (instant + offline-ready)
    const cached = await bibleRepository.getCachedChapter(
      translation.code,
      bookMeta.name,
      params.chapter,
    );
    if (cached) {
      return {
        reference: `${bookMeta.name} ${params.chapter}`,
        book: bookMeta.name,
        chapter: params.chapter,
        verseStart: null,
        verseEnd: null,
        translationCode: translation.code,
        translationName: translation.name,
        sourceAttribution: cached.sourceAttribution,
        verses: cached.verses,
        fullText: formatPassagePlainText(cached.verses),
        fromCache: true,
        cachedAt: cached.cachedAt,
      };
    }

    // 2. Load from bundled offline Bible JSON (works with zero internet)
    const bundled = await loadBundledBible(translation.code);
    const bundledVerses = bundled?.[bookMeta.name]?.[String(params.chapter)];
    if (Array.isArray(bundledVerses) && bundledVerses.length > 0) {
      const verses: BibleVerseItem[] = bundledVerses.map((text, idx) => ({
        book: bookMeta.name,
        chapter: params.chapter,
        verse: idx + 1,
        text: cleanVerseText(text),
      }));
      const fullText = formatPassagePlainText(verses);
      const sourceAttribution = translation.sourceAttribution || 'Public Domain · Bundled Offline';
      return {
        reference: `${bookMeta.name} ${params.chapter}`,
        book: bookMeta.name,
        chapter: params.chapter,
        verseStart: null,
        verseEnd: null,
        translationCode: translation.code,
        translationName: translation.name,
        sourceAttribution,
        verses,
        fullText,
        fromCache: true,
      };
    }

    // 3. If offline and not bundled/cached, fail honestly without inventing scripture
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new BibleNetworkError(
        `${bookMeta.name} ${params.chapter} (${translation.code}) is not cached for offline reading. Connect to the internet to retrieve it or enter the text manually.`,
        true,
      );
    }

    // 4. Fallback: fetch complete chapter from bible-api.com
    const queryRef = `${bookMeta.name} ${params.chapter}`;
    const url = `${PROVIDER_BASE_URL}/${encodeURIComponent(queryRef)}?translation=${encodeURIComponent(translation.code.toLowerCase())}`;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
    } catch (err) {
      window.clearTimeout(timeoutId);
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      throw new BibleNetworkError(
        isAbort
          ? 'The Bible text request timed out. Check your connection and try again.'
          : 'Unable to reach the Bible text provider while offline or disconnected.',
        typeof navigator !== 'undefined' && navigator.onLine === false,
      );
    }
    window.clearTimeout(timeoutId);

    if (response.status === 404) {
      throw new UnavailableReferenceError(
        `${queryRef} (${translation.code}) was not found by the Bible provider.`,
      );
    }

    if (response.status === 429) {
      throw new BibleNetworkError(
        'The Bible provider rate limit was briefly reached. Please wait a few seconds and retry.',
      );
    }

    if (!response.ok) {
      throw new BibleNetworkError(
        `Bible provider returned status ${response.status}. Please retry or enter the passage manually.`,
      );
    }

    let data: BibleApiResponseJson;
    try {
      data = (await response.json()) as BibleApiResponseJson;
    } catch {
      throw new BibleNetworkError('Received an unreadable response from the Bible provider.');
    }

    if (data.error || !Array.isArray(data.verses) || data.verses.length === 0) {
      throw new UnavailableReferenceError(
        data.error === 'not found'
          ? `${queryRef} (${translation.code}) is unavailable.`
          : `No verses were returned for ${queryRef}.`,
      );
    }

    const verses: BibleVerseItem[] = data.verses.map((v) => ({
      book: bookMeta.name,
      chapter: Number(v.chapter),
      verse: Number(v.verse),
      text: cleanVerseText(v.text),
    }));

    const fullText = formatPassagePlainText(verses);
    const sourceAttribution = `bible-api.com · ${data.translation_note || translation.sourceAttribution}`;

    // 4. Cache in SQLite verse_cache (only permitted translations)
    await bibleRepository.saveCachedChapter({
      translationCode: translation.code,
      book: bookMeta.name,
      chapter: params.chapter,
      verses,
      fullText,
      sourceAttribution,
    });

    return {
      reference: `${bookMeta.name} ${params.chapter}`,
      book: bookMeta.name,
      chapter: params.chapter,
      verseStart: null,
      verseEnd: null,
      translationCode: translation.code,
      translationName: translation.name,
      sourceAttribution,
      verses,
      fullText,
      fromCache: false,
    };
  },

  async fetchPassage(params: {
    bookName: string;
    chapter: number;
    verseStart?: number | null;
    verseEnd?: number | null;
    translationCode: string;
  }): Promise<BiblePassageResult> {
    const chapterResult = await this.fetchChapter({
      bookName: params.bookName,
      chapter: params.chapter,
      translationCode: params.translationCode,
    });

    const start = params.verseStart ?? null;
    const end = params.verseEnd ?? null;

    if (start === null) {
      return chapterResult;
    }

    const maxVerse = chapterResult.verses[chapterResult.verses.length - 1]?.verse ?? 0;
    if (start < 1 || start > maxVerse) {
      throw new UnavailableReferenceError(
        `${chapterResult.book} ${chapterResult.chapter} has ${maxVerse} verses. Verse ${start} is out of range.`,
      );
    }

    const effectiveEnd = end !== null ? end : start;
    if (effectiveEnd < start) {
      throw new UnavailableReferenceError(
        `Ending verse (${effectiveEnd}) cannot be smaller than starting verse (${start}).`,
      );
    }
    if (effectiveEnd > maxVerse) {
      throw new UnavailableReferenceError(
        `${chapterResult.book} ${chapterResult.chapter} has ${maxVerse} verses. Verse ${effectiveEnd} is out of range.`,
      );
    }

    const sliced = chapterResult.verses.filter(
      (v) => v.verse >= start && v.verse <= effectiveEnd,
    );
    if (sliced.length === 0) {
      throw new UnavailableReferenceError(
        `No verses found for ${formatReferenceLabel(chapterResult.book, chapterResult.chapter, start, effectiveEnd)}.`,
      );
    }

    return {
      ...chapterResult,
      reference: formatReferenceLabel(
        chapterResult.book,
        chapterResult.chapter,
        start,
        effectiveEnd,
      ),
      verseStart: start,
      verseEnd: effectiveEnd,
      verses: sliced,
      fullText: formatPassagePlainText(sliced),
    };
  },

  async fetchByReferenceString(
    referenceString: string,
    translationCode: string,
  ): Promise<BiblePassageResult> {
    const parsed = parseBibleReference(referenceString);
    if (!parsed) {
      throw new UnavailableReferenceError(
        'Enter a valid canonical Bible reference such as "John 3:16", "Romans 8:28-30", or "Psalm 23".',
      );
    }
    return this.fetchPassage({
      bookName: parsed.book.name,
      chapter: parsed.chapter,
      verseStart: parsed.verseStart,
      verseEnd: parsed.verseEnd,
      translationCode,
    });
  },
};
