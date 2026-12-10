import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Images,
  Trash2,
  X,
} from 'lucide-react';
import {
  CameraCancelledError,
  CameraPermissionError,
  cameraService,
  type CapturedSlideCandidate,
} from '../../services/camera/cameraService';
import { ocrService } from '../../services/ocr/ocrService';
import type { StagedSlideDraft } from '../../types/domain';
import { formatBytes } from '../../utils/date';

interface SlideStagingModalProps {
  open: boolean;
  scopeLabel: string;
  existingHashes: Set<string>;
  onClose: () => void;
  onSaveSlides: (
    drafts: Array<{
      bytes: Uint8Array;
      mimeType: string;
      contentHash: string;
      caption: string;
    }>,
  ) => Promise<{ savedCount: number; skippedDuplicateCount: number }>;
}

export function SlideStagingModal({
  open,
  scopeLabel,
  existingHashes,
  onClose,
  onSaveSlides,
}: SlideStagingModalProps) {
  const [staged, setStaged] = useState<StagedSlideDraft[]>([]);
  const [capturing, setCapturing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const stagedRef = useRef<StagedSlideDraft[]>([]);
  stagedRef.current = staged;

  const isNativeCamera = cameraService.isNativeCameraAvailable();
  const isNativeOcr = ocrService.isOnDeviceOcrAvailable();

  const revokeDrafts = (items: StagedSlideDraft[]) => {
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
    }
  };

  useEffect(() => {
    if (!open) {
      revokeDrafts(stagedRef.current);
      setStaged([]);
      setErrorMessage(null);
      setDuplicateNotice(null);
      setCapturing(false);
      setSaving(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      revokeDrafts(stagedRef.current);
    };
  }, []);

  if (!open) return null;

  const appendCandidates = (candidates: CapturedSlideCandidate[]) => {
    if (candidates.length === 0) return;

    const existingInModal = new Set(staged.map((s) => s.contentHash));
    const accepted: StagedSlideDraft[] = [];
    let dupCount = 0;

    for (const item of candidates) {
      if (
        existingHashes.has(item.contentHash) ||
        existingInModal.has(item.contentHash)
      ) {
        URL.revokeObjectURL(item.previewUrl);
        dupCount += 1;
        continue;
      }
      existingInModal.add(item.contentHash);
      accepted.push({
        ...item,
        caption: '',
      });
    }

    if (dupCount > 0) {
      setDuplicateNotice(
        dupCount === 1
          ? 'Skipped 1 duplicate photograph that is already attached to this sermon.'
          : `Skipped ${dupCount} duplicate photographs already attached to this sermon.`,
      );
    }

    if (accepted.length > 0) {
      setStaged((prev) => [...prev, ...accepted]);
    }
  };

  const handleTakePhoto = async () => {
    setErrorMessage(null);
    setDuplicateNotice(null);

    if (!isNativeCamera) {
      cameraInputRef.current?.click();
      return;
    }

    setCapturing(true);
    try {
      const candidate = await cameraService.captureFromNativeCamera();
      appendCandidates([candidate]);
    } catch (err) {
      if (err instanceof CameraCancelledError) {
        return;
      }
      if (err instanceof CameraPermissionError) {
        setErrorMessage(err.message);
        return;
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to capture photograph.',
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleChooseFromGallery = async () => {
    setErrorMessage(null);
    setDuplicateNotice(null);

    if (!isNativeCamera) {
      galleryInputRef.current?.click();
      return;
    }

    setCapturing(true);
    try {
      const candidates = await cameraService.pickMultipleFromNativeGallery();
      appendCandidates(candidates);
    } catch (err) {
      if (err instanceof CameraCancelledError) {
        return;
      }
      if (err instanceof CameraPermissionError) {
        setErrorMessage(err.message);
        return;
      }
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to choose gallery images.',
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleBrowserFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setCapturing(true);
    setErrorMessage(null);
    setDuplicateNotice(null);
    try {
      const candidates = await cameraService.processBrowserFiles(files);
      if (candidates.length === 0) {
        setErrorMessage('Please select valid image files (JPEG, PNG, or WebP).');
      } else {
        appendCandidates(candidates);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to read selected image files.',
      );
    } finally {
      e.target.value = '';
      setCapturing(false);
    }
  };

  const handleRemoveStaged = (tempId: string) => {
    setStaged((prev) => {
      const target = prev.find((item) => item.tempId === tempId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.tempId !== tempId);
    });
  };

  const handleCaptionChange = (tempId: string, caption: string) => {
    setStaged((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, caption } : item)),
    );
  };

  const handleSave = async () => {
    if (staged.length === 0) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      await onSaveSlides(
        staged.map((item) => ({
          bytes: item.bytes,
          mimeType: item.mimeType,
          contentHash: item.contentHash,
          caption: item.caption,
        })),
      );
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save slide attachments.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="slide-staging-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] shadow-xl overflow-hidden">
        <header className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--selah-border)]">
          <div className="min-w-0">
            <h2
              id="slide-staging-title"
              className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
            >
              Add Presentation Slides
            </h2>
            <p className="text-xs text-[var(--selah-ink-secondary)] truncate">
              {scopeLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close slide capture dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Capture / Gallery Source Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={capturing || saving}
              onClick={() => void handleTakePhoto()}
              className="min-h-[52px] px-4 py-3 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)] inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-55"
            >
              <Camera className="w-4 h-4 shrink-0 text-[var(--selah-sage)]" aria-hidden="true" />
              <span>{isNativeCamera ? 'Take Photo with Camera' : 'Camera / Photo Capture'}</span>
            </button>

            <button
              type="button"
              disabled={capturing || saving}
              onClick={() => void handleChooseFromGallery()}
              className="min-h-[52px] px-4 py-3 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)] inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-55"
            >
              <Images className="w-4 h-4 shrink-0 text-[var(--selah-sage)]" aria-hidden="true" />
              <span>
                {isNativeCamera
                  ? 'Select Multiple from Gallery'
                  : 'Select Image Files (Multiple)'}
              </span>
            </button>

            {/* Hidden browser inputs for non-native preview */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleBrowserFileChange(e)}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => void handleBrowserFileChange(e)}
              className="hidden"
            />
          </div>

          {!isNativeOcr && (
            <p className="text-xs text-[var(--selah-ink-secondary)] leading-relaxed">
              Browser preview stores original image files in local browser storage. Automatic on-device Google ML Kit text extraction runs on Android devices; in browser preview you can review photos and type or edit slide text manually after saving.
            </p>
          )}

          {duplicateNotice && (
            <div className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-3.5 text-xs text-[var(--selah-ink-secondary)] flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--selah-warning)]" />
              <span>{duplicateNotice}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-[var(--selah-danger)]/35 bg-[var(--selah-danger-soft)] p-3.5 text-xs text-[var(--selah-danger)] flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Staged Preview List */}
          {staged.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--selah-border)] p-8 text-center space-y-1.5">
              <p className="text-sm font-medium text-[var(--selah-ink)]">
                No photographs staged yet
              </p>
              <p className="text-xs text-[var(--selah-ink-secondary)]">
                Capture or select one or more slide photos above to preview them before saving.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-[var(--selah-ink-secondary)]">
                <span className="font-medium text-[var(--selah-ink)]">
                  Preview Before Saving ({staged.length}{' '}
                  {staged.length === 1 ? 'slide' : 'slides'})
                </span>
                <span>Original image quality preserved</span>
              </div>

              <div className="space-y-3">
                {staged.map((item, idx) => (
                  <div
                    key={item.tempId}
                    className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-3.5 flex flex-col sm:flex-row gap-3.5"
                  >
                    <div className="w-full sm:w-36 h-28 rounded-lg overflow-hidden border border-[var(--selah-border)] bg-black/5 shrink-0">
                      <img
                        src={item.previewUrl}
                        alt={`Staged slide ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[var(--selah-ink)] truncate">
                            Slide {idx + 1} · {item.originalName}
                          </p>
                          <p className="text-[11px] text-[var(--selah-ink-secondary)] tabular-nums">
                            {item.mimeType.replace('image/', '').toUpperCase()} ·{' '}
                            {formatBytes(item.fileSize)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStaged(item.tempId)}
                          aria-label={`Remove staged slide ${idx + 1}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <input
                        type="text"
                        value={item.caption}
                        onChange={(e) => handleCaptionChange(item.tempId, e.target.value)}
                        placeholder="Optional caption or note for this slide..."
                        aria-label={`Caption for staged slide ${idx + 1}`}
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--selah-border)] bg-[var(--selah-surface)] text-xs text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-3 px-5 py-4 border-t border-[var(--selah-border)] bg-[var(--selah-canvas)]/50">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={staged.length === 0 || saving}
            onClick={() => void handleSave()}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] disabled:opacity-55 text-[var(--selah-sage-ink)] text-sm font-medium transition-colors"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>
              {saving
                ? 'Saving Slides...'
                : `Save ${staged.length || ''} ${staged.length === 1 ? 'Slide' : 'Slides'}`}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
}
