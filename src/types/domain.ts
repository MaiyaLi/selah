export const SERVICE_TYPES = [
  'Sunday Worship',
  'Bible Study',
  'Prayer Meeting',
  'Special Service',
  'Other',
] as const;

export type ServiceType = (typeof SERVICE_TYPES)[number];

export type ThemeMode = 'light' | 'dark' | 'system';

export type AutosaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

export interface Preacher {
  id: string;
  name: string;
  normalizedName: string;
  roleTitle: string | null;
  churchOrMinistry: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface PreacherWithCount extends Preacher {
  serviceCount: number;
}

export interface ServiceRecord {
  id: string;
  title: string;
  serviceDate: string; // YYYY-MM-DD
  serviceType: ServiceType;
  preacherId: string | null;
  preacherName?: string | null;
  preacherRole?: string | null;
  location: string | null;
  summaryNotes: string;
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ServiceFilters {
  search?: string;
  serviceType?: ServiceType | 'ALL';
  preacherId?: string | 'ALL';
  dateFrom?: string;
  dateTo?: string;
  sortOrder?: 'desc' | 'asc';
  draftFilter?: 'all' | 'saved' | 'drafts';
}

export interface TranslationRecord {
  code: string;
  name: string;
  language: string;
  licenseType: 'public_domain' | 'licensed' | 'copyrighted_reference_only';
  isOfflinePermitted: boolean;
  sourceAttribution: string;
  isDefault: boolean;
  createdAt: string;
}

export interface VerseCollection {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
  bookmarkCount?: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface VerseBookmark {
  id: string;
  collectionId: string | null;
  collectionName?: string | null;
  referenceText: string;
  book: string;
  chapter: number;
  verseStart: number | null;
  verseEnd: number | null;
  translationCode: string;
  verseText: string | null;
  personalNote: string | null;
  linkedServiceId: string | null;
  linkedServiceTitle?: string | null;
  linkedServiceDate?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface BibleVerseItem {
  book: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface BiblePassageResult {
  reference: string;
  book: string;
  chapter: number;
  verseStart: number | null;
  verseEnd: number | null;
  translationCode: string;
  translationName: string;
  sourceAttribution: string;
  verses: BibleVerseItem[];
  fullText: string;
  fromCache: boolean;
  cachedAt?: string;
}

export interface ServiceScripture {
  id: string;
  serviceId: string;
  referenceText: string;
  book: string;
  chapter: number;
  verseStart: number | null;
  verseEnd: number | null;
  translationCode: string;
  verseText: string | null;
  annotation: string | null;
  sourceAttribution: string | null;
  isManuallyEdited: boolean;
  isMain: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceLesson {
  id: string;
  serviceId: string;
  title: string;
  explanation: string;
  notes: string | null;
  sortOrder: number;
  scriptures: ServiceScripture[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export const ADDITIONAL_NOTE_CATEGORIES = [
  'Definition',
  'Explanation',
  'Illustration',
  'Important quotation',
  'Historical context',
  'General teaching',
  'Personal observation',
  'Custom',
] as const;

export type AdditionalNoteCategory = (typeof ADDITIONAL_NOTE_CATEGORIES)[number];

export interface AdditionalNote {
  id: string;
  serviceId: string;
  category: AdditionalNoteCategory;
  customCategory: string | null;
  title: string;
  content: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ServiceReflection {
  id: string;
  serviceId: string;
  whatLearned: string;
  whatStoodOut: string;
  howToApply: string;
  questions: string;
  prayerNotes: string;
  createdAt: string;
  updatedAt: string;
}

export type OcrStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'manual';

export interface SlideRecord {
  id: string;
  serviceId: string;
  lessonId: string | null;
  filePath: string;
  thumbnailPath: string | null;
  mimeType: string;
  fileSize: number;
  contentHash: string | null;
  caption: string | null;
  ocrText: string | null;
  ocrRawText: string | null;
  isOcrEdited: boolean;
  ocrStatus: OcrStatus;
  ocrError: string | null;
  ocrUpdatedAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface StagedSlideDraft {
  tempId: string;
  previewUrl: string;
  bytes: Uint8Array;
  mimeType: string;
  fileSize: number;
  contentHash: string;
  originalName: string;
  caption: string;
  isDuplicateInService?: boolean;
}

export interface LastBackupInfo {
  timestamp: string;
  fileName: string;
  sizeBytes: number;
  serviceCount: number;
  slideCount: number;
  appDataVersion: number;
}

export interface AppPreferences {
  theme: ThemeMode;
  defaultTranslation: string;
}

export interface DatabaseStorageInfo {
  engine: 'sqlite-wasm-idb' | 'capacitor-sqlite-android';
  platform: 'web' | 'android';
  databaseName: string;
  estimatedSizeBytes: number;
  slideStorageBytes: number;
  totalStorageBytes: number;
  fts5Supported: boolean;
  lastBackup: LastBackupInfo | null;
  counts: {
    services: number;
    drafts: number;
    deletedServices: number;
    preachers: number;
    bookmarks: number;
    collections: number;
    translations: number;
    slides: number;
  };
}
