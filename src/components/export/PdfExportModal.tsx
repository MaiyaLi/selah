import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  Download,
  FileText,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import {
  DEFAULT_PDF_EXPORT_OPTIONS,
  pdfExportService,
  type GeneratedPdfResult,
  type PdfExportOptions,
} from '../../services/export/pdfExportService';
import { filesystemService } from '../../services/files/filesystemService';
import { formatBytes } from '../../utils/date';

interface PdfExportModalProps {
  open: boolean;
  serviceId: string;
  sermonTitle: string;
  onClose: () => void;
}

const OPTION_ITEMS: Array<{
  key: keyof PdfExportOptions;
  label: string;
  hint: string;
}> = [
  {
    key: 'includeOverviewNotes',
    label: 'Overview & General Notes',
    hint: 'Service header notes and general summary',
  },
  {
    key: 'includeMainPassage',
    label: 'Main Bible Passage',
    hint: 'Primary scripture reference and text',
  },
  {
    key: 'includeAdditionalScriptures',
    label: 'Additional Bible References',
    hint: 'Supporting sermon scriptures and annotations',
  },
  {
    key: 'includeLessons',
    label: 'Individual Sermon Lessons',
    hint: 'Ordered lessons, explanations, notes, and lesson scriptures',
  },
  {
    key: 'includeAdditionalTeachings',
    label: 'Additional Teachings',
    hint: 'Definitions, illustrations, quotes, and observations',
  },
  {
    key: 'includeSlideImages',
    label: 'Slide Photographs',
    hint: 'Scaled presentation slide images',
  },
  {
    key: 'includeSlideText',
    label: 'Extracted Slide Text (OCR)',
    hint: 'Recognized and edited text from slides',
  },
  {
    key: 'includeReflections',
    label: 'Personal Reflections',
    hint: 'Private study response and prayer notes',
  },
];

export function PdfExportModal({
  open,
  serviceId,
  sermonTitle,
  onClose,
}: PdfExportModalProps) {
  const [options, setOptions] = useState<PdfExportOptions>(
    DEFAULT_PDF_EXPORT_OPTIONS,
  );
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<GeneratedPdfResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'save' | 'share' | null>(null);

  const isNative = Capacitor.isNativePlatform();

  const buildPreview = useCallback(
    async (opts: PdfExportOptions) => {
      setGenerating(true);
      setErrorMessage(null);
      setActionMessage(null);
      try {
        const result = await pdfExportService.exportSermon(serviceId, opts);
        setGenerated(result);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(result.blob);
        });
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to generate PDF document.',
        );
      } finally {
        setGenerating(false);
      }
    },
    [serviceId],
  );

  useEffect(() => {
    if (!open) {
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setGenerated(null);
      setErrorMessage(null);
      setActionMessage(null);
      return;
    }

    setOptions(DEFAULT_PDF_EXPORT_OPTIONS);
    void buildPreview(DEFAULT_PDF_EXPORT_OPTIONS);
  }, [open, buildPreview]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!open) return null;

  const allSelected = OPTION_ITEMS.every((item) => options[item.key]);

  const toggleOption = (key: keyof PdfExportOptions) => {
    const next = { ...options, [key]: !options[key] };
    setOptions(next);
    void buildPreview(next);
  };

  const handleToggleAll = () => {
    const targetValue = !allSelected;
    const next: PdfExportOptions = {
      includeOverviewNotes: targetValue,
      includeMainPassage: targetValue,
      includeAdditionalScriptures: targetValue,
      includeLessons: targetValue,
      includeAdditionalTeachings: targetValue,
      includeReflections: targetValue,
      includeSlideImages: targetValue,
      includeSlideText: targetValue,
    };
    setOptions(next);
    void buildPreview(next);
  };

  const handleSavePdf = async () => {
    if (!generated) return;
    setBusyAction('save');
    setErrorMessage(null);
    setActionMessage(null);
    try {
      const res = await filesystemService.saveExportFile(
        generated.fileName,
        generated.bytes,
        'application/pdf',
      );
      setActionMessage(
        res.method === 'native'
          ? `Saved PDF to Documents (${generated.fileName}).`
          : `Downloaded ${generated.fileName}.`,
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save PDF file.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSharePdf = async () => {
    if (!generated) return;
    setBusyAction('share');
    setErrorMessage(null);
    setActionMessage(null);
    try {
      const res = await filesystemService.shareExportFile(
        generated.fileName,
        generated.bytes,
        'application/pdf',
        sermonTitle || 'Selah Sermon Notes',
      );
      if (res.shared) {
        setActionMessage(
          res.method === 'download'
            ? `Downloaded ${generated.fileName} (direct file sharing unavailable in this browser).`
            : 'PDF ready to share.',
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to share PDF file.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-export-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] shadow-2xl overflow-hidden">
        <header className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--selah-border)]">
          <div className="min-w-0">
            <h2
              id="pdf-export-title"
              className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
            >
              Export Sermon PDF
            </h2>
            <p className="text-xs text-[var(--selah-ink-secondary)] truncate">
              {sermonTitle || 'Untitled Service Note'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PDF export modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Export Section Options */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-[var(--selah-ink)]">
                Included Sections
              </h3>
              <button
                type="button"
                onClick={handleToggleAll}
                className="text-xs font-medium text-[var(--selah-sage)] dark:text-[#9EC1A8] hover:underline"
              >
                {allSelected ? 'Deselect all' : 'Select all sections'}
              </button>
            </div>

            <div className="space-y-2">
              {OPTION_ITEMS.map((item) => {
                const checked = options[item.key];
                return (
                  <label
                    key={item.key}
                    className="flex items-start gap-3 p-3 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] cursor-pointer hover:bg-[var(--selah-subtle)]/35 transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOption(item.key)}
                      className="mt-0.5 h-4 w-4 rounded border-[var(--selah-border)] accent-[var(--selah-sage)]"
                    />
                    <span className="min-w-0 space-y-0.5">
                      <span className="block text-xs sm:text-sm font-medium text-[var(--selah-ink)]">
                        {item.label}
                      </span>
                      <span className="block text-[11px] text-[var(--selah-ink-secondary)]">
                        {item.hint}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Right: Live PDF Preview */}
          <div className="lg:col-span-7 flex flex-col space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-[var(--selah-ink)]">
                Document Preview
              </h3>
              {generated && (
                <span className="text-xs text-[var(--selah-ink-secondary)] tabular-nums">
                  {generated.pageCount}{' '}
                  {generated.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                  {formatBytes(generated.bytes.byteLength)}
                </span>
              )}
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--selah-danger)]/35 bg-[var(--selah-danger-soft)] p-3.5 text-xs text-[var(--selah-danger)] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {actionMessage && (
              <div className="rounded-xl border border-[var(--selah-sage)]/35 bg-[var(--selah-sage-soft)] p-3 text-xs text-[var(--selah-sage)] dark:text-[#9EC1A8]">
                {actionMessage}
              </div>
            )}

            <div className="flex-1 min-h-[340px] sm:min-h-[420px] rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] overflow-hidden flex items-center justify-center">
              {generating ? (
                <div className="flex flex-col items-center gap-2 text-xs text-[var(--selah-ink-secondary)]">
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>Formatting sermon PDF...</span>
                </div>
              ) : previewUrl && !isNative ? (
                <iframe
                  title="Sermon PDF Preview"
                  src={previewUrl}
                  className="w-full h-[420px] border-0 bg-white"
                />
              ) : generated ? (
                <div className="p-6 text-center space-y-3 max-w-sm">
                  <FileText
                    className="w-10 h-10 mx-auto text-[var(--selah-sage)]"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[var(--selah-ink)]">
                      {generated.fileName}
                    </p>
                    <p className="text-xs text-[var(--selah-ink-secondary)]">
                      {generated.pageCount}{' '}
                      {generated.pageCount === 1 ? 'page' : 'pages'} formatted (
                      {formatBytes(generated.bytes.byteLength)}). Tap Save or Share below to open on your device.
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--selah-ink-secondary)]">
                  PDF preview unavailable.
                </p>
              )}
            </div>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-3 px-5 py-4 border-t border-[var(--selah-border)] bg-[var(--selah-canvas)]/50">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!generated || generating || busyAction !== null}
            onClick={() => void handleSharePdf()}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] disabled:opacity-50 text-sm font-medium text-[var(--selah-ink)] transition-colors"
          >
            <Share2 className="w-4 h-4" aria-hidden="true" />
            <span>{busyAction === 'share' ? 'Preparing...' : 'Share PDF'}</span>
          </button>
          <button
            type="button"
            disabled={!generated || generating || busyAction !== null}
            onClick={() => void handleSavePdf()}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] disabled:opacity-50 text-[var(--selah-sage-ink)] text-sm font-medium transition-colors"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{busyAction === 'save' ? 'Saving...' : 'Save PDF'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
