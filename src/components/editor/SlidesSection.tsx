import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Eye,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import { SlideImage } from '../slides/SlideImage';
import type { ServiceLesson, SlideRecord } from '../../types/domain';
import { formatBytes } from '../../utils/date';

interface SlidesSectionProps {
  slides: SlideRecord[];
  lessons: ServiceLesson[];
  onOpenAttachModal: (lessonId: string | null) => void;
  onOpenViewer: (slideId: string, scopeSlides: SlideRecord[]) => void;
  onReorderServiceSlides: (index: number, direction: 'up' | 'down') => Promise<void>;
  onDeleteSlide: (slideId: string) => Promise<void>;
  onRetryOcr: (slideId: string) => Promise<void>;
}

function formatOcrBadgeText(slide: SlideRecord): string {
  switch (slide.ocrStatus) {
    case 'processing':
      return 'Reading text...';
    case 'completed':
      if (!slide.ocrText || !slide.ocrText.trim()) {
        return 'No text detected';
      }
      return slide.isOcrEdited ? 'OCR edited' : 'Text extracted';
    case 'manual':
      return 'Text added manually';
    case 'failed':
      return 'OCR failed';
    case 'pending':
    default:
      return 'OCR pending';
  }
}

export function SlidesSection({
  slides,
  lessons,
  onOpenAttachModal,
  onOpenViewer,
  onReorderServiceSlides,
  onDeleteSlide,
  onRetryOcr,
}: SlidesSectionProps) {
  const [deleteTarget, setDeleteTarget] = useState<SlideRecord | null>(null);

  const serviceLevelSlides = slides.filter((s) => s.lessonId === null);
  const lessonSlides = slides.filter((s) => s.lessonId !== null);
  const lessonTitleById = new Map(
    lessons.map((l, idx) => [l.id, l.title.trim() || `Lesson ${idx + 1}`]),
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    await onDeleteSlide(id);
  };

  return (
    <section aria-labelledby="slides-section-heading" className="space-y-6">
      <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="slides-section-heading"
              className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
            >
              Presentation Slides
            </h2>
            <p className="text-xs text-[var(--selah-ink-secondary)]">
              Photograph slides or attach images from your gallery. Extracted slide text is stored separately from your written notes.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenAttachModal(null)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Add Slide Photos</span>
          </button>
        </div>

        {serviceLevelSlides.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--selah-border)] p-6 text-center space-y-2">
            <p className="text-sm font-medium text-[var(--selah-ink)]">
              No service slides attached yet
            </p>
            <p className="text-xs text-[var(--selah-ink-secondary)] max-w-md mx-auto leading-relaxed">
              Add slides to the sermon as a whole here, or attach slides directly inside individual lessons in the Lessons tab.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {serviceLevelSlides.map((slide, idx) => (
              <article
                key={slide.id}
                className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-3.5 sm:p-4 flex flex-col sm:flex-row gap-4"
              >
                <button
                  type="button"
                  onClick={() => onOpenViewer(slide.id, serviceLevelSlides)}
                  className="w-full sm:w-40 h-32 rounded-xl overflow-hidden border border-[var(--selah-border)] bg-black/5 shrink-0 text-left focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                >
                  <SlideImage
                    filePath={slide.filePath}
                    alt={slide.caption || `Service slide ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--selah-ink-muted)] tabular-nums">
                          Slide {idx + 1} of {serviceLevelSlides.length} ·{' '}
                          {formatOcrBadgeText(slide)}
                        </p>
                        <p className="text-sm font-medium text-[var(--selah-ink)] truncate">
                          {slide.caption?.trim() || 'Untitled Slide'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void onReorderServiceSlides(idx, 'up')}
                          aria-label={`Move slide ${idx + 1} up`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] disabled:opacity-35"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === serviceLevelSlides.length - 1}
                          onClick={() => void onReorderServiceSlides(idx, 'down')}
                          aria-label={`Move slide ${idx + 1} down`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] disabled:opacity-35"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(slide)}
                          aria-label={`Delete slide ${idx + 1}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {slide.ocrText && slide.ocrText.trim() ? (
                      <p className="text-xs text-[var(--selah-ink-secondary)] line-clamp-2 leading-relaxed">
                        {slide.ocrText}
                      </p>
                    ) : slide.ocrError ? (
                      <p className="text-xs text-[var(--selah-danger)] line-clamp-2">
                        {slide.ocrError}
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--selah-ink-secondary)]">
                        {formatBytes(slide.fileSize)} · Open slide to inspect or edit extracted text.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenViewer(slide.id, serviceLevelSlides)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View &amp; Edit Text</span>
                    </button>

                    {slide.ocrStatus === 'failed' && (
                      <button
                        type="button"
                        onClick={() => void onRetryOcr(slide.id)}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Retry OCR</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Quick overview of slides attached inside individual lessons */}
        {lessonSlides.length > 0 && (
          <div className="pt-4 border-t border-[var(--selah-border)] space-y-3">
            <h3 className="text-xs font-medium text-[var(--selah-ink-secondary)]">
              Slides Attached to Individual Lessons ({lessonSlides.length})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {lessonSlides.map((slide) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => onOpenViewer(slide.id, slides)}
                  className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-2 text-left space-y-1.5 hover:bg-[var(--selah-subtle)]/40 transition-colors"
                >
                  <div className="h-24 w-full rounded-lg overflow-hidden bg-black/5">
                    <SlideImage
                      filePath={slide.filePath}
                      alt={slide.caption || 'Lesson slide'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-[11px] font-medium text-[var(--selah-ink)] truncate">
                    {slide.lessonId
                      ? lessonTitleById.get(slide.lessonId) ?? 'Lesson Slide'
                      : 'Lesson Slide'}
                  </p>
                  <p className="text-[11px] text-[var(--selah-ink-secondary)] truncate">
                    {formatOcrBadgeText(slide)}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete slide photograph?"
        description="This removes the slide image file and its extracted OCR text from local storage."
        confirmLabel="Delete Slide"
        destructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
