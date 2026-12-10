import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Camera,
  Edit2,
  Plus,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import { SlideImage } from '../slides/SlideImage';
import type {
  ServiceLesson,
  ServiceScripture,
  SlideRecord,
} from '../../types/domain';

interface LessonsSectionProps {
  lessons: ServiceLesson[];
  slides: SlideRecord[];
  onAddLesson: (title: string, explanation: string, notes: string) => Promise<void>;
  onChangeLesson: (
    lessonId: string,
    patch: { title?: string; explanation?: string; notes?: string },
  ) => void;
  onBlurLesson: () => void;
  onReorderLesson: (index: number, direction: 'up' | 'down') => Promise<void>;
  onDeleteLesson: (lessonId: string) => Promise<void>;
  onOpenLinkScripture: (lessonId: string, existing: ServiceScripture | null) => void;
  onUnlinkScripture: (lessonId: string, scriptureId: string) => Promise<void>;
  onOpenAttachSlide: (lessonId: string) => void;
  onOpenViewSlide: (slideId: string, lessonSlides: SlideRecord[]) => void;
}

export function LessonsSection({
  lessons,
  slides,
  onAddLesson,
  onChangeLesson,
  onBlurLesson,
  onReorderLesson,
  onDeleteLesson,
  onOpenLinkScripture,
  onUnlinkScripture,
  onOpenAttachSlide,
  onOpenViewSlide,
}: LessonsSectionProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newExplanation, setNewExplanation] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [adding, setAdding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ServiceLesson | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      await onAddLesson(
        newTitle.trim() || `Lesson ${lessons.length + 1}`,
        newExplanation,
        newNotes,
      );
      setNewTitle('');
      setNewExplanation('');
      setNewNotes('');
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    await onDeleteLesson(id);
  };

  return (
    <section
      aria-labelledby="lessons-section-heading"
      className="space-y-6"
    >
      <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="lessons-section-heading"
              className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
            >
              Sermon Lessons
            </h2>
            <p className="text-xs text-[var(--selah-ink-secondary)]">
              Record each individual lesson, supporting scriptures, and detailed explanations in order.
            </p>
          </div>
          <span className="text-xs text-[var(--selah-ink-secondary)] tabular-nums">
            {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
          </span>
        </div>

        {lessons.length === 0 ? (
          <p className="text-sm text-[var(--selah-ink-secondary)] py-2">
            No lessons added yet. Use the form below to record the first point or lesson from the sermon.
          </p>
        ) : (
          <div className="space-y-5">
            {lessons.map((lesson, idx) => (
              <article
                key={lesson.id}
                className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--selah-border)]">
                  <span className="text-xs font-semibold text-[var(--selah-ink-muted)] tabular-nums">
                    Lesson {idx + 1} of {lessons.length}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void onReorderLesson(idx, 'up')}
                      aria-label={`Move lesson ${idx + 1} up`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] disabled:opacity-35 transition-colors"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === lessons.length - 1}
                      onClick={() => void onReorderLesson(idx, 'down')}
                      aria-label={`Move lesson ${idx + 1} down`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] disabled:opacity-35 transition-colors"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const lessonSlideCount = slides.filter(
                          (s) => s.lessonId === lesson.id,
                        ).length;
                        const hasText =
                          lesson.title.trim() ||
                          lesson.explanation.trim() ||
                          (lesson.notes?.trim() ?? '') ||
                          lesson.scriptures.length > 0 ||
                          lessonSlideCount > 0;
                        if (hasText) {
                          setDeleteTarget(lesson);
                        } else {
                          void onDeleteLesson(lesson.id);
                        }
                      }}
                      aria-label={`Delete lesson ${lesson.title || idx + 1}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`lesson-title-${lesson.id}`}
                    className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                  >
                    Lesson Title
                  </label>
                  <input
                    id={`lesson-title-${lesson.id}`}
                    type="text"
                    value={lesson.title}
                    onChange={(e) =>
                      onChangeLesson(lesson.id, { title: e.target.value })
                    }
                    onBlur={onBlurLesson}
                    placeholder="e.g., Remaining Anchored in Christ"
                    className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] font-serif-journal text-base text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`lesson-explanation-${lesson.id}`}
                    className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                  >
                    Explanation
                  </label>
                  <textarea
                    id={`lesson-explanation-${lesson.id}`}
                    rows={6}
                    value={lesson.explanation}
                    onChange={(e) =>
                      onChangeLesson(lesson.id, { explanation: e.target.value })
                    }
                    onBlur={onBlurLesson}
                    placeholder="Write the teaching explanation, examples, and exposition in full..."
                    className="w-full px-3.5 py-3 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-sm sm:text-base leading-relaxed text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y min-h-[140px]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`lesson-notes-${lesson.id}`}
                    className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                  >
                    Additional Lesson Notes (Optional)
                  </label>
                  <textarea
                    id={`lesson-notes-${lesson.id}`}
                    rows={2}
                    value={lesson.notes ?? ''}
                    onChange={(e) =>
                      onChangeLesson(lesson.id, { notes: e.target.value })
                    }
                    onBlur={onBlurLesson}
                    placeholder="Cross-references, brief reminders, or side notes..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-sm leading-relaxed text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
                  />
                </div>

                {/* Supporting Scriptures for this Lesson */}
                <div className="pt-2 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--selah-ink-secondary)]">
                      Supporting Bible References ({lesson.scriptures.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenLinkScripture(lesson.id, null)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add Scripture</span>
                    </button>
                  </div>

                  {lesson.scriptures.map((sc) => (
                    <div
                      key={sc.id}
                      className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-serif-journal text-sm font-medium text-[var(--selah-ink)]">
                            {sc.referenceText} ({sc.translationCode})
                          </p>
                          {sc.sourceAttribution && (
                            <p className="text-[11px] text-[var(--selah-ink-secondary)]">
                              {sc.sourceAttribution}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenLinkScripture(lesson.id, sc)}
                            aria-label={`Edit ${sc.referenceText}`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)]"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onUnlinkScripture(lesson.id, sc.id)}
                            aria-label={`Remove ${sc.referenceText}`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {sc.verseText && (
                        <p className="font-serif-journal text-sm leading-relaxed text-[var(--selah-ink)]">
                          {sc.verseText}
                        </p>
                      )}
                      {sc.annotation && (
                        <p className="text-xs text-[var(--selah-ink-secondary)]">
                          Note: {sc.annotation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Lesson-Specific Slide Attachments */}
                {(() => {
                  const lessonSlides = slides.filter((s) => s.lessonId === lesson.id);
                  return (
                    <div className="pt-2 border-t border-[var(--selah-border)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--selah-ink-secondary)]">
                          Slide Photos ({lessonSlides.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenAttachSlide(lesson.id)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
                        >
                          <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Attach Slide</span>
                        </button>
                      </div>

                      {lessonSlides.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {lessonSlides.map((slide, sIdx) => (
                            <button
                              key={slide.id}
                              type="button"
                              onClick={() => onOpenViewSlide(slide.id, lessonSlides)}
                              className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-2 text-left space-y-1.5 hover:bg-[var(--selah-subtle)]/40 transition-colors"
                            >
                              <div className="h-24 w-full rounded-lg overflow-hidden bg-black/5">
                                <SlideImage
                                  filePath={slide.filePath}
                                  alt={slide.caption || `Lesson slide ${sIdx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <p className="text-[11px] font-medium text-[var(--selah-ink)] truncate">
                                {slide.caption?.trim() || `Slide ${sIdx + 1}`}
                              </p>
                              <p className="text-[11px] text-[var(--selah-ink-secondary)] truncate">
                                {slide.ocrText && slide.ocrText.trim()
                                  ? slide.ocrText
                                  : slide.ocrStatus === 'failed'
                                    ? 'OCR failed · Tap to view'
                                    : 'Tap to inspect or edit text'}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </article>
            ))}
          </div>
        )}

        {/* Add New Lesson Form */}
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-dashed border-[var(--selah-border)] p-4 sm:p-5 space-y-3"
        >
          <p className="text-sm font-medium text-[var(--selah-ink)]">
            Add Another Lesson
          </p>
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={`Lesson ${lessons.length + 1} title (optional)`}
            aria-label="New lesson title"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
          />
          <textarea
            rows={4}
            value={newExplanation}
            onChange={(e) => setNewExplanation(e.target.value)}
            placeholder="Lesson explanation..."
            aria-label="New lesson explanation"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm leading-relaxed text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
          />
          <textarea
            rows={2}
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            placeholder="Additional lesson notes (optional)..."
            aria-label="New lesson additional notes"
            className="w-full px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm leading-relaxed text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
          />
          <button
            type="submit"
            disabled={adding}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] disabled:opacity-60 text-[var(--selah-sage-ink)] text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{adding ? 'Adding Lesson...' : 'Add Lesson'}</span>
          </button>
        </form>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this lesson?"
        description={`Remove "${deleteTarget?.title.trim() || 'this lesson'}", its linked scripture associations, and any slide photographs attached exclusively to this lesson?`}
        confirmLabel="Delete Lesson"
        destructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
