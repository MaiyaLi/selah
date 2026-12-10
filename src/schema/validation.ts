import { z } from 'zod';
import { SERVICE_TYPES } from '../types/domain';

export function normalizeTextKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export const PreacherInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Preacher name must be at least 2 characters.')
    .max(120, 'Preacher name must be 120 characters or fewer.'),
  roleTitle: z
    .string()
    .trim()
    .max(100, 'Role or title must be 100 characters or fewer.')
    .optional()
    .nullable(),
  churchOrMinistry: z
    .string()
    .trim()
    .max(140, 'Church or ministry must be 140 characters or fewer.')
    .optional()
    .nullable(),
  notes: z
    .string()
    .trim()
    .max(1000, 'Notes must be 1000 characters or fewer.')
    .optional()
    .nullable(),
});

export type PreacherInput = z.infer<typeof PreacherInputSchema>;

export const ServiceInputSchema = z.object({
  title: z
    .string()
    .trim()
    .max(200, 'Sermon title must be 200 characters or fewer.'),
  serviceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid service date (YYYY-MM-DD).'),
  serviceType: z.enum(SERVICE_TYPES),
  preacherId: z.string().uuid().optional().nullable(),
  location: z
    .string()
    .trim()
    .max(160, 'Location must be 160 characters or fewer.')
    .optional()
    .nullable(),
  summaryNotes: z.string().max(100000, 'Notes exceed maximum length.'),
  isDraft: z.boolean(),
});

export type ServiceInput = z.infer<typeof ServiceInputSchema>;

export const CollectionInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Collection name must be at least 2 characters.')
    .max(80, 'Collection name must be 80 characters or fewer.'),
  description: z
    .string()
    .trim()
    .max(300, 'Description must be 300 characters or fewer.')
    .optional()
    .nullable(),
});

export type CollectionInput = z.infer<typeof CollectionInputSchema>;

export const BookmarkInputSchema = z.object({
  collectionId: z.string().uuid().optional().nullable(),
  referenceText: z
    .string()
    .trim()
    .min(3, 'Enter a valid Bible reference (e.g., John 3:16).')
    .max(100),
  book: z.string().trim().min(2).max(60),
  chapter: z.number().int().min(1).max(150),
  verseStart: z.number().int().min(1).max(176).optional().nullable(),
  verseEnd: z.number().int().min(1).max(176).optional().nullable(),
  translationCode: z.string().trim().min(2).max(20),
  verseText: z.string().trim().max(5000).optional().nullable(),
  personalNote: z.string().trim().max(2000).optional().nullable(),
  linkedServiceId: z.string().uuid().optional().nullable(),
});

export type BookmarkInput = z.infer<typeof BookmarkInputSchema>;

export const ScriptureInputSchema = z.object({
  referenceText: z.string().trim().min(3, 'Enter a valid Bible reference.').max(120),
  book: z.string().trim().min(2).max(60),
  chapter: z.number().int().min(1).max(150),
  verseStart: z.number().int().min(1).max(176).optional().nullable(),
  verseEnd: z.number().int().min(1).max(176).optional().nullable(),
  translationCode: z.string().trim().min(2).max(20),
  verseText: z.string().trim().max(25000).optional().nullable(),
  annotation: z.string().trim().max(4000).optional().nullable(),
  sourceAttribution: z.string().trim().max(240).optional().nullable(),
  isManuallyEdited: z.boolean().default(false),
  isMain: z.boolean().default(false),
});

export type ScriptureInput = z.infer<typeof ScriptureInputSchema>;

export const LessonInputSchema = z.object({
  title: z.string().trim().max(200),
  explanation: z.string().max(100000),
  notes: z.string().max(20000).optional().nullable(),
});

export type LessonInput = z.infer<typeof LessonInputSchema>;

export const AdditionalNoteInputSchema = z.object({
  category: z.enum([
    'Definition',
    'Explanation',
    'Illustration',
    'Important quotation',
    'Historical context',
    'General teaching',
    'Personal observation',
    'Custom',
  ]),
  customCategory: z.string().trim().max(80).optional().nullable(),
  title: z.string().trim().max(200),
  content: z.string().max(50000),
});

export type AdditionalNoteInput = z.infer<typeof AdditionalNoteInputSchema>;

export const ReflectionInputSchema = z.object({
  whatLearned: z.string().max(50000),
  whatStoodOut: z.string().max(50000),
  howToApply: z.string().max(50000),
  questions: z.string().max(50000),
  prayerNotes: z.string().max(50000),
});

export type ReflectionInput = z.infer<typeof ReflectionInputSchema>;

export const SlideDetailsInputSchema = z.object({
  caption: z
    .string()
    .trim()
    .max(500, 'Slide caption must be 500 characters or fewer.')
    .optional()
    .nullable(),
  ocrText: z
    .string()
    .max(100000, 'Extracted slide text exceeds maximum length.')
    .optional()
    .nullable(),
});

export type SlideDetailsInput = z.infer<typeof SlideDetailsInputSchema>;
