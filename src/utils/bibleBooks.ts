export interface BibleBookMeta {
  order: number;
  name: string;
  testament: 'OT' | 'NT';
  chapters: number;
  aliases: string[];
}

export const BIBLE_BOOKS: BibleBookMeta[] = [
  { order: 1, name: 'Genesis', testament: 'OT', chapters: 50, aliases: ['gen', 'ge', 'gn'] },
  { order: 2, name: 'Exodus', testament: 'OT', chapters: 40, aliases: ['exod', 'exo', 'ex'] },
  { order: 3, name: 'Leviticus', testament: 'OT', chapters: 27, aliases: ['lev', 'le', 'lv'] },
  { order: 4, name: 'Numbers', testament: 'OT', chapters: 36, aliases: ['num', 'nu', 'nm', 'nb'] },
  { order: 5, name: 'Deuteronomy', testament: 'OT', chapters: 34, aliases: ['deut', 'deu', 'dt'] },
  { order: 6, name: 'Joshua', testament: 'OT', chapters: 24, aliases: ['josh', 'jos', 'jsh'] },
  { order: 7, name: 'Judges', testament: 'OT', chapters: 21, aliases: ['judg', 'jdg', 'jg', 'jdgs'] },
  { order: 8, name: 'Ruth', testament: 'OT', chapters: 4, aliases: ['rut', 'rth', 'ru'] },
  { order: 9, name: '1 Samuel', testament: 'OT', chapters: 31, aliases: ['1 sam', '1sam', '1sa', 'i samuel'] },
  { order: 10, name: '2 Samuel', testament: 'OT', chapters: 24, aliases: ['2 sam', '2sam', '2sa', 'ii samuel'] },
  { order: 11, name: '1 Kings', testament: 'OT', chapters: 22, aliases: ['1 kgs', '1kgs', '1ki', 'i kings'] },
  { order: 12, name: '2 Kings', testament: 'OT', chapters: 25, aliases: ['2 kgs', '2kgs', '2ki', 'ii kings'] },
  { order: 13, name: '1 Chronicles', testament: 'OT', chapters: 29, aliases: ['1 chr', '1chr', '1ch'] },
  { order: 14, name: '2 Chronicles', testament: 'OT', chapters: 36, aliases: ['2 chr', '2chr', '2ch'] },
  { order: 15, name: 'Ezra', testament: 'OT', chapters: 10, aliases: ['ezr'] },
  { order: 16, name: 'Nehemiah', testament: 'OT', chapters: 13, aliases: ['neh', 'ne'] },
  { order: 17, name: 'Esther', testament: 'OT', chapters: 10, aliases: ['est', 'es'] },
  { order: 18, name: 'Job', testament: 'OT', chapters: 42, aliases: ['jb'] },
  { order: 19, name: 'Psalms', testament: 'OT', chapters: 150, aliases: ['psalm', 'ps', 'psa', 'psm', 'pss'] },
  { order: 20, name: 'Proverbs', testament: 'OT', chapters: 31, aliases: ['prov', 'pro', 'pr', 'prv'] },
  { order: 21, name: 'Ecclesiastes', testament: 'OT', chapters: 12, aliases: ['eccl', 'ecc', 'ec', 'qoh'] },
  { order: 22, name: 'Song of Solomon', testament: 'OT', chapters: 8, aliases: ['song', 'sos', 'canticles', 'song of songs'] },
  { order: 23, name: 'Isaiah', testament: 'OT', chapters: 66, aliases: ['isa', 'is'] },
  { order: 24, name: 'Jeremiah', testament: 'OT', chapters: 52, aliases: ['jer', 'je', 'jr'] },
  { order: 25, name: 'Lamentations', testament: 'OT', chapters: 5, aliases: ['lam', 'la'] },
  { order: 26, name: 'Ezekiel', testament: 'OT', chapters: 48, aliases: ['ezek', 'eze', 'ezk'] },
  { order: 27, name: 'Daniel', testament: 'OT', chapters: 12, aliases: ['dan', 'da', 'dn'] },
  { order: 28, name: 'Hosea', testament: 'OT', chapters: 14, aliases: ['hos', 'ho'] },
  { order: 29, name: 'Joel', testament: 'OT', chapters: 3, aliases: ['joe', 'jl'] },
  { order: 30, name: 'Amos', testament: 'OT', chapters: 9, aliases: ['amo', 'am'] },
  { order: 31, name: 'Obadiah', testament: 'OT', chapters: 1, aliases: ['obad', 'oba', 'ob'] },
  { order: 32, name: 'Jonah', testament: 'OT', chapters: 4, aliases: ['jon', 'jnh'] },
  { order: 33, name: 'Micah', testament: 'OT', chapters: 7, aliases: ['mic', 'mc'] },
  { order: 34, name: 'Nahum', testament: 'OT', chapters: 3, aliases: ['nah', 'na'] },
  { order: 35, name: 'Habakkuk', testament: 'OT', chapters: 3, aliases: ['hab', 'hb'] },
  { order: 36, name: 'Zephaniah', testament: 'OT', chapters: 3, aliases: ['zeph', 'zep', 'zp'] },
  { order: 37, name: 'Haggai', testament: 'OT', chapters: 2, aliases: ['hag', 'hg'] },
  { order: 38, name: 'Zechariah', testament: 'OT', chapters: 14, aliases: ['zech', 'zec', 'zc'] },
  { order: 39, name: 'Malachi', testament: 'OT', chapters: 4, aliases: ['mal', 'ml'] },
  { order: 40, name: 'Matthew', testament: 'NT', chapters: 28, aliases: ['matt', 'mat', 'mt'] },
  { order: 41, name: 'Mark', testament: 'NT', chapters: 16, aliases: ['mrk', 'mk', 'mr'] },
  { order: 42, name: 'Luke', testament: 'NT', chapters: 24, aliases: ['luk', 'lk'] },
  { order: 43, name: 'John', testament: 'NT', chapters: 21, aliases: ['jhn', 'jn'] },
  { order: 44, name: 'Acts', testament: 'NT', chapters: 28, aliases: ['act', 'ac'] },
  { order: 45, name: 'Romans', testament: 'NT', chapters: 16, aliases: ['rom', 'ro', 'rm'] },
  { order: 46, name: '1 Corinthians', testament: 'NT', chapters: 16, aliases: ['1 cor', '1cor', '1co', 'i corinthians'] },
  { order: 47, name: '2 Corinthians', testament: 'NT', chapters: 13, aliases: ['2 cor', '2cor', '2co', 'ii corinthians'] },
  { order: 48, name: 'Galatians', testament: 'NT', chapters: 6, aliases: ['gal', 'ga'] },
  { order: 49, name: 'Ephesians', testament: 'NT', chapters: 6, aliases: ['eph', 'ep'] },
  { order: 50, name: 'Philippians', testament: 'NT', chapters: 4, aliases: ['phil', 'php', 'pp'] },
  { order: 51, name: 'Colossians', testament: 'NT', chapters: 4, aliases: ['col', 'co'] },
  { order: 52, name: '1 Thessalonians', testament: 'NT', chapters: 5, aliases: ['1 thess', '1thess', '1th'] },
  { order: 53, name: '2 Thessalonians', testament: 'NT', chapters: 3, aliases: ['2 thess', '2thess', '2th'] },
  { order: 54, name: '1 Timothy', testament: 'NT', chapters: 6, aliases: ['1 tim', '1tim', '1ti'] },
  { order: 55, name: '2 Timothy', testament: 'NT', chapters: 4, aliases: ['2 tim', '2tim', '2ti'] },
  { order: 56, name: 'Titus', testament: 'NT', chapters: 3, aliases: ['tit', 'ti'] },
  { order: 57, name: 'Philemon', testament: 'NT', chapters: 1, aliases: ['phlm', 'phm', 'pm'] },
  { order: 58, name: 'Hebrews', testament: 'NT', chapters: 13, aliases: ['heb', 'he'] },
  { order: 59, name: 'James', testament: 'NT', chapters: 5, aliases: ['jas', 'jm'] },
  { order: 60, name: '1 Peter', testament: 'NT', chapters: 5, aliases: ['1 pet', '1pet', '1pe', '1pt'] },
  { order: 61, name: '2 Peter', testament: 'NT', chapters: 3, aliases: ['2 pet', '2pet', '2pe', '2pt'] },
  { order: 62, name: '1 John', testament: 'NT', chapters: 5, aliases: ['1 jn', '1jn', '1jo'] },
  { order: 63, name: '2 John', testament: 'NT', chapters: 1, aliases: ['2 jn', '2jn', '2jo'] },
  { order: 64, name: '3 John', testament: 'NT', chapters: 1, aliases: ['3 jn', '3jn', '3jo'] },
  { order: 65, name: 'Jude', testament: 'NT', chapters: 1, aliases: ['jud', 'jd'] },
  { order: 66, name: 'Revelation', testament: 'NT', chapters: 22, aliases: ['rev', 're', 'apocalypse'] },
];

export interface ParsedBibleReference {
  book: BibleBookMeta;
  chapter: number;
  verseStart: number | null;
  verseEnd: number | null;
  formatted: string;
}

export function findBibleBook(input: string): BibleBookMeta | null {
  const cleaned = input.trim().toLowerCase().replace(/\./g, '');
  if (!cleaned) return null;
  for (const book of BIBLE_BOOKS) {
    if (book.name.toLowerCase() === cleaned || book.aliases.includes(cleaned)) {
      return book;
    }
  }
  return null;
}

export function parseBibleReference(raw: string): ParsedBibleReference | null {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  const match = /^([1-3]?\s*[A-Za-z][A-Za-z\s.]+?)\s+(\d+)(?::(\d+)(?:\s*[-–]\s*(\d+))?)?$/.exec(trimmed);
  if (!match) return null;

  const book = findBibleBook(match[1]);
  if (!book) return null;

  const chapter = Number(match[2]);
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) {
    return null;
  }

  const verseStart = match[3] ? Number(match[3]) : null;
  const verseEnd = match[4] ? Number(match[4]) : null;

  if (verseStart !== null && (!Number.isInteger(verseStart) || verseStart < 1 || verseStart > 176)) {
    return null;
  }
  if (verseEnd !== null && (verseStart === null || verseEnd < verseStart || verseEnd > 176)) {
    return null;
  }

  let formatted = `${book.name} ${chapter}`;
  if (verseStart !== null) {
    formatted += `:${verseStart}`;
    if (verseEnd !== null && verseEnd !== verseStart) {
      formatted += `-${verseEnd}`;
    }
  }

  return {
    book,
    chapter,
    verseStart,
    verseEnd,
    formatted,
  };
}
