import React from 'react';
import { AlertCircle, Loader2, RefreshCw, WifiOff } from 'lucide-react';
import type { BiblePassageResult } from '../types/domain';

interface ScripturePassageViewProps {
  reference: string;
  translationCode: string;
  passage: BiblePassageResult | null;
  loading: boolean;
  error: string | null;
  isOfflineError?: boolean;
  isUnsupportedTranslation?: boolean;
  onRetry?: () => void;
  onManualEntry?: () => void;
  actions?: React.ReactNode;
}

export function ScripturePassageView({
  reference,
  translationCode,
  passage,
  loading,
  error,
  isOfflineError = false,
  isUnsupportedTranslation = false,
  onRetry,
  onManualEntry,
  actions,
}: ScripturePassageViewProps) {
  return (
    <section
      aria-label={`Scripture passage ${reference}`}
      className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-[var(--selah-border)]">
        <div className="space-y-1">
          <h2 className="font-serif-journal text-2xl font-medium text-[var(--selah-ink)]">
            {passage?.reference || reference}
          </h2>
          <p className="text-xs text-[var(--selah-ink-secondary)]">
            <span>{passage?.translationName || translationCode}</span>
            <span aria-hidden="true"> · </span>
            <span>{translationCode}</span>
            {passage && (
              <>
                <span aria-hidden="true"> · </span>
                <span>
                  {passage.fromCache
                    ? 'Available offline (cached)'
                    : passage.sourceAttribution}
                </span>
              </>
            )}
          </p>
        </div>

        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>

      {loading && (
        <div className="py-8 flex flex-col items-center justify-center gap-2.5 text-center">
          <Loader2
            className="w-5 h-5 animate-spin text-[var(--selah-sage)] dark:text-[#9EC1A8]"
            aria-hidden="true"
          />
          <p className="text-sm text-[var(--selah-ink-secondary)]">
            Retrieving {reference} ({translationCode})...
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            {isOfflineError ? (
              <WifiOff
                className="w-4 h-4 text-[var(--selah-warning)] mt-0.5 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="w-4 h-4 text-[var(--selah-danger)] mt-0.5 shrink-0"
                aria-hidden="true"
              />
            )}
            <p className="text-sm text-[var(--selah-ink)] leading-relaxed">{error}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onRetry && !isUnsupportedTranslation && (
              <button
                type="button"
                onClick={onRetry}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-xs font-medium transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
            {onManualEntry && (
              <button
                type="button"
                onClick={onManualEntry}
                className="min-h-[40px] inline-flex items-center px-3.5 py-1.5 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors"
              >
                Enter Passage Text Manually
              </button>
            )}
          </div>
        </div>
      )}

      {!loading && !error && passage && (
        <div className="space-y-4">
          <div className="font-serif-journal text-[17px] leading-[1.85] text-[var(--selah-ink)] max-w-[68ch] space-y-2.5">
            {passage.verses.map((v) => (
              <p key={`${v.chapter}-${v.verse}`} className="m-0">
                <sup className="font-sans text-[11px] font-semibold text-[var(--selah-ink-muted)] mr-1.5 tabular-nums select-none">
                  {v.verse}
                </sup>
                <span>{v.text}</span>
              </p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
