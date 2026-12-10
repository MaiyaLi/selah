import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { bibleRepository } from '../repositories/bibleRepository';
import {
  BibleNetworkError,
  bibleProviderService,
  UnavailableReferenceError,
  UnsupportedTranslationError,
} from '../services/bible/bibleProviderService';
import type { ScriptureInput } from '../schema/validation';
import type { ServiceScripture, TranslationRecord } from '../types/domain';
import {
  BIBLE_BOOKS,
  findBibleBook,
  parseBibleReference,
  type BibleBookMeta,
} from '../utils/bibleBooks';

interface ScripturePickerModalProps {
  open: boolean;
  title: string;
  defaultTranslation: string;
  isMain?: boolean;
  editingScripture?: ServiceScripture | null;
  onClose: () => void;
  onSave: (input: ScriptureInput) => Promise<void>;
}

export function ScripturePickerModal({
  open,
  title,
  defaultTranslation,
  isMain = false,
  editingScripture = null,
  onClose,
  onSave,
}: ScripturePickerModalProps) {
  const [translations, setTranslations] = useState<TranslationRecord[]>([]);
  const [translationCode, setTranslationCode] = useState(defaultTranslation || 'WEB');
  const [selectedBook, setSelectedBook] = useState<BibleBookMeta>(BIBLE_BOOKS[42]); // John
  const [chapter, setChapter] = useState<number>(3);
  const [verseStart, setVerseStart] = useState<string>('16');
  const [verseEnd, setVerseEnd] = useState<string>('');
  const [availableVerses, setAvailableVerses] = useState<number[]>([]);

  const [quickRef, setQuickRef] = useState('');
  const [quickRefError, setQuickRefError] = useState<string | null>(null);

  const [verseText, setVerseText] = useState('');
  const [annotation, setAnnotation] = useState('');
  const [sourceAttribution, setSourceAttribution] = useState<string | null>(null);
  const [isManuallyEdited, setIsManuallyEdited] = useState(false);

  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [confirmOverwriteManual, setConfirmOverwriteManual] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void bibleRepository.listTranslations().then(setTranslations);
  }, [open]);

  const retrievePassage = useCallback(
    async (
      params: {
        bookName: string;
        chapterNum: number;
        startNum: number | null;
        endNum: number | null;
        transCode: string;
      },
      options: { applyText: boolean },
    ) => {
      setFetching(true);
      setFetchError(null);
      try {
        const chapterData = await bibleProviderService.fetchChapter({
          bookName: params.bookName,
          chapter: params.chapterNum,
          translationCode: params.transCode,
        });
        setAvailableVerses(chapterData.verses.map((v) => v.verse));

        const passage = await bibleProviderService.fetchPassage({
          bookName: params.bookName,
          chapter: params.chapterNum,
          verseStart: params.startNum,
          verseEnd: params.endNum,
          translationCode: params.transCode,
        });

        if (options.applyText) {
          setVerseText(passage.fullText);
          setSourceAttribution(
            passage.fromCache
              ? `${passage.sourceAttribution} (Cached offline)`
              : passage.sourceAttribution,
          );
          setIsManuallyEdited(false);
        }
      } catch (err) {
        if (
          err instanceof UnsupportedTranslationError ||
          err instanceof UnavailableReferenceError ||
          err instanceof BibleNetworkError
        ) {
          setFetchError(err.message);
        } else {
          setFetchError('Unable to retrieve passage. You may enter the verse text manually below.');
        }
        if (err instanceof UnsupportedTranslationError) {
          setAvailableVerses([]);
        }
      } finally {
        setFetching(false);
      }
    },
    [],
  );

  // Initialize modal state when opened
  useEffect(() => {
    if (!open) return;
    setQuickRef('');
    setQuickRefError(null);
    setSaveError(null);
    setFetchError(null);
    setConfirmOverwriteManual(false);

    if (editingScripture) {
      const bookMeta = findBibleBook(editingScripture.book) ?? BIBLE_BOOKS[42];
      setSelectedBook(bookMeta);
      setChapter(editingScripture.chapter);
      setVerseStart(
        editingScripture.verseStart !== null ? String(editingScripture.verseStart) : '',
      );
      setVerseEnd(
        editingScripture.verseEnd !== null &&
          editingScripture.verseEnd !== editingScripture.verseStart
          ? String(editingScripture.verseEnd)
          : '',
      );
      setTranslationCode(editingScripture.translationCode);
      setVerseText(editingScripture.verseText ?? '');
      setAnnotation(editingScripture.annotation ?? '');
      setSourceAttribution(editingScripture.sourceAttribution ?? null);
      setIsManuallyEdited(editingScripture.isManuallyEdited);

      // Load available verse numbers silently without overwriting existing/edited text
      void retrievePassage(
        {
          bookName: bookMeta.name,
          chapterNum: editingScripture.chapter,
          startNum: editingScripture.verseStart,
          endNum: editingScripture.verseEnd,
          transCode: editingScripture.translationCode,
        },
        { applyText: !editingScripture.verseText && !editingScripture.isManuallyEdited },
      );
    } else {
      const initialTrans = defaultTranslation || 'WEB';
      setSelectedBook(BIBLE_BOOKS[42]);
      setChapter(3);
      setVerseStart('16');
      setVerseEnd('');
      setTranslationCode(initialTrans);
      setVerseText('');
      setAnnotation('');
      setSourceAttribution(null);
      setIsManuallyEdited(false);

      void retrievePassage(
        {
          bookName: BIBLE_BOOKS[42].name,
          chapterNum: 3,
          startNum: 16,
          endNum: null,
          transCode: initialTrans,
        },
        { applyText: true },
      );
    }
  }, [open, editingScripture, defaultTranslation, retrievePassage]);

  const composedReference = useMemo(() => {
    const startNum = verseStart.trim() ? Number(verseStart.trim()) : null;
    const endNum = verseEnd.trim() ? Number(verseEnd.trim()) : null;
    let ref = `${selectedBook.name} ${chapter}`;
    if (startNum && Number.isInteger(startNum) && startNum >= 1) {
      ref += `:${startNum}`;
      if (endNum && Number.isInteger(endNum) && endNum > startNum) {
        ref += `-${endNum}`;
      }
    }
    return ref;
  }, [selectedBook.name, chapter, verseStart, verseEnd]);

  if (!open) return null;

  const triggerSelectionFetch = (next: {
    bookName?: string;
    chapterNum?: number;
    startStr?: string;
    endStr?: string;
    transCode?: string;
  }) => {
    const bName = next.bookName ?? selectedBook.name;
    const cNum = next.chapterNum ?? chapter;
    const sStr = next.startStr !== undefined ? next.startStr : verseStart;
    const eStr = next.endStr !== undefined ? next.endStr : verseEnd;
    const tCode = next.transCode ?? translationCode;

    const startNum = sStr.trim() ? Number(sStr.trim()) : null;
    const endNum = eStr.trim() ? Number(eStr.trim()) : null;

    if (isManuallyEdited) {
      // Never silently overwrite manually edited verse text
      void retrievePassage(
        {
          bookName: bName,
          chapterNum: cNum,
          startNum,
          endNum,
          transCode: tCode,
        },
        { applyText: false },
      );
      return;
    }

    void retrievePassage(
      {
        bookName: bName,
        chapterNum: cNum,
        startNum,
        endNum,
        transCode: tCode,
      },
      { applyText: true },
    );
  };

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    setQuickRefError(null);
    const parsed = parseBibleReference(quickRef);
    if (!parsed) {
      setQuickRefError(
        'Enter a valid reference like "John 3:16", "Romans 8:28-30", or "Psalm 23".',
      );
      return;
    }
    setSelectedBook(parsed.book);
    setChapter(parsed.chapter);
    const nextStart = parsed.verseStart ? String(parsed.verseStart) : '';
    const nextEnd =
      parsed.verseEnd && parsed.verseEnd !== parsed.verseStart
        ? String(parsed.verseEnd)
        : '';
    setVerseStart(nextStart);
    setVerseEnd(nextEnd);
    setQuickRef('');
    triggerSelectionFetch({
      bookName: parsed.book.name,
      chapterNum: parsed.chapter,
      startStr: nextStart,
      endStr: nextEnd,
    });
  };

  const handleManualRefresh = () => {
    if (isManuallyEdited && !confirmOverwriteManual) {
      setConfirmOverwriteManual(true);
      return;
    }
    setConfirmOverwriteManual(false);
    const startNum = verseStart.trim() ? Number(verseStart.trim()) : null;
    const endNum = verseEnd.trim() ? Number(verseEnd.trim()) : null;
    void retrievePassage(
      {
        bookName: selectedBook.name,
        chapterNum: chapter,
        startNum,
        endNum,
        transCode: translationCode,
      },
      { applyText: true },
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    const parsed = parseBibleReference(composedReference);
    if (!parsed) {
      setSaveError('Please select a valid chapter and verse range.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        referenceText: parsed.formatted,
        book: parsed.book.name,
        chapter: parsed.chapter,
        verseStart: parsed.verseStart,
        verseEnd: parsed.verseEnd,
        translationCode,
        verseText: verseText.trim() || null,
        annotation: annotation.trim() || null,
        sourceAttribution:
          isManuallyEdited || !sourceAttribution
            ? sourceAttribution || 'Manual entry'
            : sourceAttribution,
        isManuallyEdited,
        isMain,
      });
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save scripture passage.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scripture-picker-title"
    >
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 shadow-xl max-h-[92dvh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[var(--selah-border)]">
          <h2
            id="scripture-picker-title"
            className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scripture selector"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:bg-[var(--selah-subtle)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick reference jump */}
        <form onSubmit={handleQuickJump} className="space-y-1.5">
          <label
            htmlFor="modal-quick-ref"
            className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
          >
            Quick Reference Lookup
          </label>
          <div className="flex gap-2">
            <input
              id="modal-quick-ref"
              type="text"
              value={quickRef}
              onChange={(e) => setQuickRef(e.target.value)}
              placeholder="e.g., John 3:16, Romans 8:28-30, Psalm 23"
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
            >
              Load
            </button>
          </div>
          {quickRefError && (
            <p className="text-xs text-[var(--selah-danger)]">{quickRefError}</p>
          )}
        </form>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Interactive Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="modal-translation"
                className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
              >
                Translation
              </label>
              <select
                id="modal-translation"
                value={translationCode}
                onChange={(e) => {
                  const nextTrans = e.target.value;
                  setTranslationCode(nextTrans);
                  triggerSelectionFetch({ transCode: nextTrans });
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)]"
              >
                {translations.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.code} — {t.name}
                    {t.isOfflinePermitted ? '' : ' (Manual entry)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-book"
                className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
              >
                Book
              </label>
              <select
                id="modal-book"
                value={selectedBook.order}
                onChange={(e) => {
                  const nextBook =
                    BIBLE_BOOKS.find((b) => b.order === Number(e.target.value)) ??
                    BIBLE_BOOKS[0];
                  setSelectedBook(nextBook);
                  setChapter(1);
                  setVerseStart('');
                  setVerseEnd('');
                  triggerSelectionFetch({
                    bookName: nextBook.name,
                    chapterNum: 1,
                    startStr: '',
                    endStr: '',
                  });
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)]"
              >
                {BIBLE_BOOKS.map((b) => (
                  <option key={b.order} value={b.order}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="modal-chapter"
                className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
              >
                Chapter
              </label>
              <select
                id="modal-chapter"
                value={chapter}
                onChange={(e) => {
                  const nextCh = Number(e.target.value);
                  setChapter(nextCh);
                  setVerseStart('');
                  setVerseEnd('');
                  triggerSelectionFetch({
                    chapterNum: nextCh,
                    startStr: '',
                    endStr: '',
                  });
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] tabular-nums"
              >
                {Array.from({ length: selectedBook.chapters }, (_, i) => i + 1).map(
                  (num) => (
                    <option key={num} value={num}>
                      {num}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-verse-start"
                className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
              >
                Start Verse
              </label>
              {availableVerses.length > 0 ? (
                <select
                  id="modal-verse-start"
                  value={verseStart}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setVerseStart(nextStart);
                    if (!nextStart) {
                      setVerseEnd('');
                    } else if (verseEnd && Number(verseEnd) < Number(nextStart)) {
                      setVerseEnd('');
                    }
                    triggerSelectionFetch({
                      startStr: nextStart,
                      endStr: !nextStart
                        ? ''
                        : verseEnd && Number(verseEnd) < Number(nextStart)
                          ? ''
                          : verseEnd,
                    });
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] tabular-nums"
                >
                  <option value="">Full Chapter</option>
                  {availableVerses.map((v) => (
                    <option key={v} value={String(v)}>
                      {v}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="modal-verse-start"
                  type="number"
                  min={1}
                  max={176}
                  value={verseStart}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setVerseStart(nextStart);
                    triggerSelectionFetch({ startStr: nextStart });
                  }}
                  placeholder="All"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] tabular-nums"
                />
              )}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="modal-verse-end"
                className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
              >
                End Verse
              </label>
              {availableVerses.length > 0 ? (
                <select
                  id="modal-verse-end"
                  value={verseEnd}
                  disabled={!verseStart}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    setVerseEnd(nextEnd);
                    triggerSelectionFetch({ endStr: nextEnd });
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] tabular-nums disabled:opacity-50"
                >
                  <option value="">Single verse</option>
                  {availableVerses
                    .filter((v) => !verseStart || v >= Number(verseStart))
                    .map((v) => (
                      <option key={v} value={String(v)}>
                        {v}
                      </option>
                    ))}
                </select>
              ) : (
                <input
                  id="modal-verse-end"
                  type="number"
                  min={1}
                  max={176}
                  disabled={!verseStart}
                  value={verseEnd}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    setVerseEnd(nextEnd);
                    triggerSelectionFetch({ endStr: nextEnd });
                  }}
                  placeholder="Optional"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] tabular-nums disabled:opacity-50"
                />
              )}
            </div>
          </div>

          {/* Retrieval Status */}
          {fetching && (
            <div className="flex items-center gap-2 text-xs text-[var(--selah-ink-secondary)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Retrieving {composedReference} ({translationCode})...</span>
            </div>
          )}

          {fetchError && (
            <div className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-3 flex items-start justify-between gap-3 text-xs text-[var(--selah-ink-secondary)]">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--selah-warning)] shrink-0 mt-0.5" />
                <span>{fetchError}</span>
              </div>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="shrink-0 font-medium text-[var(--selah-sage)] dark:text-[#9EC1A8] hover:underline"
              >
                Retry
              </button>
            </div>
          )}

          {confirmOverwriteManual && (
            <div className="rounded-xl border border-[var(--selah-warning)]/40 bg-[var(--selah-warning-soft)] p-3 text-xs text-[var(--selah-ink)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>
                You manually edited this passage text. Refreshing will replace your edits with the provider text.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmOverwriteManual(false)}
                  className="px-2.5 py-1 rounded-lg border border-[var(--selah-border)] bg-[var(--selah-surface)]"
                >
                  Keep My Edits
                </button>
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="px-2.5 py-1 rounded-lg bg-[var(--selah-sage)] text-[var(--selah-sage-ink)] font-medium"
                >
                  Replace Text
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="modal-verse-text"
                className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
              >
                Passage Text ({composedReference} · {translationCode})
                {isManuallyEdited ? ' · Manually edited' : ''}
              </label>
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={fetching}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--selah-sage)] dark:text-[#9EC1A8] hover:underline disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Refresh Text</span>
              </button>
            </div>
            <textarea
              id="modal-verse-text"
              rows={5}
              value={verseText}
              onChange={(e) => {
                setVerseText(e.target.value);
                setIsManuallyEdited(true);
              }}
              placeholder="Retrieved passage text appears here. You may also type or correct text manually."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] font-serif-journal text-sm leading-relaxed text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
            />
            {sourceAttribution && (
              <p className="text-[11px] text-[var(--selah-ink-secondary)]">
                Source: {sourceAttribution}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="modal-scripture-annotation"
              className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
            >
              Personal Annotation (Optional)
            </label>
            <textarea
              id="modal-scripture-annotation"
              rows={2}
              value={annotation}
              onChange={(e) => setAnnotation(e.target.value)}
              placeholder="Notes on this passage..."
              className="w-full px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
            />
          </div>

          {saveError && (
            <p className="text-xs text-[var(--selah-danger)]">{saveError}</p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] disabled:opacity-60 text-[var(--selah-sage-ink)] text-sm font-medium"
            >
              {saving ? 'Saving...' : 'Save Passage'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
