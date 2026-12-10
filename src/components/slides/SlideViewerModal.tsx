import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { ocrService } from '../../services/ocr/ocrService';
import type { SlideRecord } from '../../types/domain';
import { formatBytes, formatShortTime } from '../../utils/date';
import { SlideImage } from './SlideImage';

interface SlideViewerModalProps {
  open: boolean;
  slides: SlideRecord[];
  initialSlideId: string | null;
  readOnly?: boolean;
  onClose: () => void;
  onSaveDetails?: (
    slideId: string,
    payload: { caption: string; ocrText: string },
  ) => Promise<void>;
  onRetryOcr?: (
    slideId: string,
    options: { allowOverwriteManual: boolean },
  ) => Promise<void>;
  onRestoreOriginalOcr?: (slideId: string) => Promise<void>;
  onDeleteSlide?: (slideId: string) => Promise<void>;
}

function getOcrStatusSummary(slide: SlideRecord): {
  label: string;
  tone: 'neutral' | 'sage' | 'warning' | 'danger';
} {
  switch (slide.ocrStatus) {
    case 'processing':
      return { label: 'Reading slide text on device...', tone: 'warning' };
    case 'completed':
      if (!slide.ocrText || slide.ocrText.trim().length === 0) {
        return { label: 'Completed · No readable text detected', tone: 'neutral' };
      }
      return {
        label: slide.isOcrEdited
          ? 'OCR extracted · Manually corrected'
          : 'On-device OCR complete',
        tone: 'sage',
      };
    case 'manual':
      return { label: 'Manually entered slide text', tone: 'sage' };
    case 'failed':
      return {
        label: slide.ocrError || 'Text recognition could not complete',
        tone: 'danger',
      };
    case 'pending':
    default:
      return { label: 'Text recognition pending', tone: 'neutral' };
  }
}

export function SlideViewerModal({
  open,
  slides,
  initialSlideId,
  readOnly = false,
  onClose,
  onSaveDetails,
  onRetryOcr,
  onRestoreOriginalOcr,
  onDeleteSlide,
}: SlideViewerModalProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [captionDraft, setCaptionDraft] = useState('');
  const [ocrTextDraft, setOcrTextDraft] = useState('');
  const [savingEdits, setSavingEdits] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [retryingOcr, setRetryingOcr] = useState(false);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const isNativeOcr = ocrService.isOnDeviceOcrAvailable();

  useEffect(() => {
    if (!open || slides.length === 0) return;
    if (initialSlideId) {
      const idx = slides.findIndex((s) => s.id === initialSlideId);
      setCurrentIndex(idx >= 0 ? idx : 0);
    } else {
      setCurrentIndex(0);
    }
  }, [open, initialSlideId, slides.length]);

  const activeSlide = slides[currentIndex] ?? null;

  useEffect(() => {
    if (!activeSlide) return;
    setCaptionDraft(activeSlide.caption ?? '');
    setOcrTextDraft(activeSlide.ocrText ?? '');
    setSaveMessage(null);
    setConfirmOverwriteOpen(false);
    setConfirmDeleteOpen(false);
  }, [
    activeSlide?.id,
    activeSlide?.caption,
    activeSlide?.ocrText,
    activeSlide?.ocrStatus,
    activeSlide?.isOcrEdited,
  ]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (
        e.key === 'ArrowLeft' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      } else if (
        e.key === 'ArrowRight' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'INPUT'
      ) {
        setCurrentIndex((prev) => Math.min(slides.length - 1, prev + 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, slides.length, onClose]);

  if (!open || !activeSlide) return null;

  const hasUnsavedChanges =
    captionDraft !== (activeSlide.caption ?? '') ||
    ocrTextDraft !== (activeSlide.ocrText ?? '');

  const canRestoreOriginal =
    !readOnly &&
    activeSlide.ocrRawText !== null &&
    (ocrTextDraft !== activeSlide.ocrRawText || activeSlide.isOcrEdited);

  const statusInfo = getOcrStatusSummary(activeSlide);

  const handleSaveTextAndCaption = async () => {
    if (!onSaveDetails || readOnly) return;
    setSavingEdits(true);
    setSaveMessage(null);
    try {
      await onSaveDetails(activeSlide.id, {
        caption: captionDraft,
        ocrText: ocrTextDraft,
      });
      setSaveMessage('Saved');
    } finally {
      setSavingEdits(false);
    }
  };

  const handleRequestRetryOcr = async (forceOverwrite = false) => {
    if (!onRetryOcr || readOnly) return;
    if (
      !forceOverwrite &&
      activeSlide.isOcrEdited &&
      (activeSlide.ocrText?.trim().length ?? 0) > 0
    ) {
      setConfirmOverwriteOpen(true);
      return;
    }

    setConfirmOverwriteOpen(false);
    setRetryingOcr(true);
    try {
      await onRetryOcr(activeSlide.id, { allowOverwriteManual: forceOverwrite });
    } finally {
      setRetryingOcr(false);
    }
  };

  const handleRestoreOriginal = async () => {
    if (!onRestoreOriginalOcr || readOnly) return;
    setSavingEdits(true);
    try {
      await onRestoreOriginalOcr(activeSlide.id);
      setSaveMessage('Original OCR text restored');
    } finally {
      setSavingEdits(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!onDeleteSlide || readOnly) return;
    const deletedId = activeSlide.id;
    const nextLength = slides.length - 1;
    setConfirmDeleteOpen(false);
    await onDeleteSlide(deletedId);
    if (nextLength <= 0) {
      onClose();
    } else if (currentIndex >= nextLength) {
      setCurrentIndex(nextLength - 1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-black/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="slide-viewer-title"
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[92vh] max-w-4xl flex flex-col sm:rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] shadow-2xl overflow-hidden">
        {/* Viewer Top Navigation Bar */}
        <header className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[var(--selah-border)]">
          <div className="min-w-0">
            <h2
              id="slide-viewer-title"
              className="font-serif-journal text-lg font-medium text-[var(--selah-ink)] tabular-nums"
            >
              Slide {currentIndex + 1} of {slides.length}
            </h2>
            <p className="text-xs text-[var(--selah-ink-secondary)] truncate">
              {activeSlide.mimeType.replace('image/', '').toUpperCase()} ·{' '}
              {formatBytes(activeSlide.fileSize)}
              {activeSlide.ocrUpdatedAt
                ? ` · Updated ${formatShortTime(activeSlide.ocrUpdatedAt)}`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              aria-label="Previous slide"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] hover:bg-[var(--selah-subtle)] disabled:opacity-35 text-[var(--selah-ink)] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={currentIndex >= slides.length - 1}
              onClick={() =>
                setCurrentIndex((prev) => Math.min(slides.length - 1, prev + 1))
              }
              aria-label="Next slide"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] hover:bg-[var(--selah-subtle)] disabled:opacity-35 text-[var(--selah-ink)] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {!readOnly && onDeleteSlide && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="Delete slide"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)] transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close slide viewer"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Delete Slide Confirmation */}
          {confirmDeleteOpen && (
            <div className="rounded-xl border border-[var(--selah-danger)]/40 bg-[var(--selah-danger-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs sm:text-sm text-[var(--selah-danger)] font-medium">
                Permanently delete this slide photograph and its extracted text?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-xs font-medium text-[var(--selah-ink)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDelete()}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[var(--selah-danger)] text-white text-xs font-medium"
                >
                  Delete Slide
                </button>
              </div>
            </div>
          )}

          {/* Slide Image Preview */}
          <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] overflow-hidden flex items-center justify-center min-h-[220px] max-h-[48vh]">
            <SlideImage
              filePath={activeSlide.filePath}
              alt={activeSlide.caption || `Presentation slide ${currentIndex + 1}`}
              className="w-full max-h-[48vh] object-contain"
            />
          </div>

          {/* Caption / Optional Notes */}
          <div className="space-y-1.5">
            <label
              htmlFor="slide-viewer-caption"
              className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
            >
              Slide Caption or Notes
            </label>
            {readOnly ? (
              <p className="text-sm text-[var(--selah-ink)] leading-relaxed">
                {activeSlide.caption?.trim() || 'No caption added.'}
              </p>
            ) : (
              <input
                id="slide-viewer-caption"
                type="text"
                value={captionDraft}
                onChange={(e) => {
                  setCaptionDraft(e.target.value);
                  setSaveMessage(null);
                }}
                placeholder="Add a brief caption or context note for this slide..."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
              />
            )}
          </div>

          {/* Extracted Text & OCR Controls */}
          <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-sm font-medium text-[var(--selah-ink)]">
                  Extracted Slide Text (OCR)
                </h3>
                <p
                  className={`text-xs ${
                    statusInfo.tone === 'danger'
                      ? 'text-[var(--selah-danger)]'
                      : statusInfo.tone === 'sage'
                        ? 'text-[var(--selah-sage)] dark:text-[#9EC1A8]'
                        : statusInfo.tone === 'warning'
                          ? 'text-[var(--selah-warning)]'
                          : 'text-[var(--selah-ink-secondary)]'
                  }`}
                >
                  {statusInfo.label}
                </p>
              </div>

              {!readOnly && onRetryOcr && (
                <div className="flex flex-wrap items-center gap-2">
                  {canRestoreOriginal && onRestoreOriginalOcr && (
                    <button
                      type="button"
                      disabled={savingEdits || retryingOcr}
                      onClick={() => void handleRestoreOriginal()}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Restore Original OCR</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={retryingOcr || activeSlide.ocrStatus === 'processing'}
                    onClick={() => void handleRequestRetryOcr(false)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] disabled:opacity-55 text-xs font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${retryingOcr ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{retryingOcr ? 'Scanning...' : 'Retry OCR'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Confirmation before overwriting manually corrected OCR text */}
            {confirmOverwriteOpen && (
              <div className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-3.5 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-[var(--selah-ink)]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--selah-warning)]" />
                  <span>
                    You have manually edited this slide&apos;s text. Re-running OCR will replace your manual edits with a fresh recognition scan.
                  </span>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmOverwriteOpen(false)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--selah-border)] text-xs font-medium text-[var(--selah-ink)]"
                  >
                    Keep My Edits
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRequestRetryOcr(true)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--selah-sage)] text-[var(--selah-sage-ink)] text-xs font-medium"
                  >
                    Replace with Fresh OCR
                  </button>
                </div>
              </div>
            )}

            {!readOnly && !isNativeOcr && (
              <p className="text-xs text-[var(--selah-ink-secondary)] leading-relaxed">
                On-device Google ML Kit Text Recognition runs on native Android devices. In browser preview, you can manually enter or edit extracted slide text below so it remains searchable across your sermon journal.
              </p>
            )}

            {readOnly ? (
              activeSlide.ocrText && activeSlide.ocrText.trim() ? (
                <pre className="font-sans text-sm leading-relaxed text-[var(--selah-ink)] whitespace-pre-wrap break-words">
                  {activeSlide.ocrText}
                </pre>
              ) : (
                <p className="text-sm text-[var(--selah-ink-secondary)] italic">
                  No extracted text recorded for this slide yet.
                </p>
              )
            ) : (
              <div className="space-y-3">
                <textarea
                  rows={6}
                  value={ocrTextDraft}
                  onChange={(e) => {
                    setOcrTextDraft(e.target.value);
                    setSaveMessage(null);
                  }}
                  placeholder="Extracted slide text appears here. You can correct OCR recognition mistakes or type slide text manually..."
                  aria-label="Extracted slide text editor"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-sm leading-relaxed text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y min-h-[140px]"
                />

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--selah-ink-secondary)]">
                    {saveMessage
                      ? saveMessage
                      : hasUnsavedChanges
                        ? 'Unsaved edits'
                        : 'Text & caption up to date'}
                  </span>
                  <button
                    type="button"
                    disabled={!hasUnsavedChanges || savingEdits}
                    onClick={() => void handleSaveTextAndCaption()}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] disabled:opacity-45 text-[var(--selah-sage-ink)] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{savingEdits ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
