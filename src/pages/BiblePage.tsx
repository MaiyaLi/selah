import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ExternalLink,
  FolderPlus,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDatabaseContext } from '../app/DatabaseProvider';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { ScripturePassageView } from '../components/ScripturePassageView';
import {
  bibleRepository,
  DuplicateBookmarkError,
} from '../repositories/bibleRepository';
import { serviceRepository } from '../repositories/serviceRepository';
import {
  BibleNetworkError,
  bibleProviderService,
  UnavailableReferenceError,
  UnsupportedTranslationError,
} from '../services/bible/bibleProviderService';
import type {
  BiblePassageResult,
  ServiceRecord,
  TranslationRecord,
  VerseBookmark,
  VerseCollection,
} from '../types/domain';
import {
  BIBLE_BOOKS,
  parseBibleReference,
  type BibleBookMeta,
} from '../utils/bibleBooks';
import { formatServiceDate } from '../utils/date';

export function BiblePage() {
  const { preferences } = useDatabaseContext();

  const [translations, setTranslations] = useState<TranslationRecord[]>([]);
  const [collections, setCollections] = useState<VerseCollection[]>([]);
  const [bookmarks, setBookmarks] = useState<VerseBookmark[]>([]);
  const [sermons, setSermons] = useState<ServiceRecord[]>([]);

  const [selectedTranslation, setSelectedTranslation] = useState<string>(
    preferences.defaultTranslation || 'WEB',
  );
  const [activeCollectionId, setActiveCollectionId] = useState<string>('ALL');

  // Book, Chapter & Verse selector state
  const [bookSearch, setBookSearch] = useState('');
  const [testamentFilter, setTestamentFilter] = useState<'ALL' | 'OT' | 'NT'>('ALL');
  const [selectedBook, setSelectedBook] = useState<BibleBookMeta>(BIBLE_BOOKS[42]); // John
  const [chapter, setChapter] = useState<number>(3);
  const [verseStart, setVerseStart] = useState<string>('16');
  const [verseEnd, setVerseEnd] = useState<string>('');
  const [availableVerses, setAvailableVerses] = useState<number[]>([]);

  // Retrieved passage state
  const [passage, setPassage] = useState<BiblePassageResult | null>(null);
  const [loadingPassage, setLoadingPassage] = useState(false);
  const [passageError, setPassageError] = useState<string | null>(null);
  const [isOfflineError, setIsOfflineError] = useState(false);
  const [isUnsupportedTranslation, setIsUnsupportedTranslation] = useState(false);
  const [showManualEntry, setShowManualEntry] = useState(false);
  const requestSeqRef = useRef(0);

  // Quick reference jump
  const [quickRefInput, setQuickRefInput] = useState('');
  const [quickRefError, setQuickRefError] = useState<string | null>(null);

  // Bookmark form state
  const [showBookmarkPanel, setShowBookmarkPanel] = useState(false);
  const [manualVerseText, setManualVerseText] = useState('');
  const [personalNote, setPersonalNote] = useState('');
  const [targetCollectionId, setTargetCollectionId] = useState<string>('');
  const [linkedServiceId, setLinkedServiceId] = useState<string>('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState<VerseBookmark | null>(null);
  const [savingBookmark, setSavingBookmark] = useState(false);

  // New collection quick form
  const [newCollectionName, setNewCollectionName] = useState('');
  const [collectionError, setCollectionError] = useState<string | null>(null);
  const [deleteBookmarkTarget, setDeleteBookmarkTarget] =
    useState<VerseBookmark | null>(null);

  const loadBibleData = useCallback(async () => {
    const [transList, colList, bmList, serviceList] = await Promise.all([
      bibleRepository.listTranslations(),
      bibleRepository.listCollections(),
      bibleRepository.listBookmarks(
        activeCollectionId === 'ALL' ? null : activeCollectionId,
      ),
      serviceRepository.list({ draftFilter: 'all', sortOrder: 'desc' }),
    ]);
    setTranslations(transList);
    setCollections(colList);
    setBookmarks(bmList);
    setSermons(serviceList);
    if (!targetCollectionId && colList.length > 0) {
      setTargetCollectionId(colList[0].id);
    }
  }, [activeCollectionId, targetCollectionId]);

  useEffect(() => {
    void loadBibleData();
  }, [loadBibleData]);

  useEffect(() => {
    setSelectedTranslation(preferences.defaultTranslation || 'WEB');
  }, [preferences.defaultTranslation]);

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

  const fetchSelectedPassage = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoadingPassage(true);
    setPassageError(null);
    setIsOfflineError(false);
    setIsUnsupportedTranslation(false);

    const startNum = verseStart.trim() ? Number(verseStart.trim()) : null;
    const endNum = verseEnd.trim() ? Number(verseEnd.trim()) : null;

    try {
      // Load full chapter first (hits SQLite verse_cache when available) to get exact verse numbers
      const chapterResult = await bibleProviderService.fetchChapter({
        bookName: selectedBook.name,
        chapter,
        translationCode: selectedTranslation,
      });

      if (seq !== requestSeqRef.current) return;
      setAvailableVerses(chapterResult.verses.map((v) => v.verse));

      const result = await bibleProviderService.fetchPassage({
        bookName: selectedBook.name,
        chapter,
        verseStart: startNum,
        verseEnd: endNum,
        translationCode: selectedTranslation,
      });

      if (seq !== requestSeqRef.current) return;
      setPassage(result);
      setShowManualEntry(false);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setPassage(null);

      if (err instanceof UnsupportedTranslationError) {
        setIsUnsupportedTranslation(true);
        setAvailableVerses([]);
        setPassageError(err.message);
      } else if (err instanceof UnavailableReferenceError) {
        setPassageError(err.message);
      } else if (err instanceof BibleNetworkError) {
        setIsOfflineError(err.isOffline);
        setPassageError(err.message);
      } else {
        setPassageError(
          err instanceof Error ? err.message : 'Unable to retrieve passage.',
        );
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoadingPassage(false);
      }
    }
  }, [selectedBook.name, chapter, verseStart, verseEnd, selectedTranslation]);

  useEffect(() => {
    void fetchSelectedPassage();
  }, [fetchSelectedPassage]);

  const filteredBooks = useMemo(() => {
    const term = bookSearch.trim().toLowerCase();
    return BIBLE_BOOKS.filter((book) => {
      if (testamentFilter !== 'ALL' && book.testament !== testamentFilter) {
        return false;
      }
      if (!term) return true;
      return (
        book.name.toLowerCase().includes(term) ||
        book.aliases.some((alias) => alias.includes(term))
      );
    });
  }, [bookSearch, testamentFilter]);

  const currentTranslationObj = useMemo(
    () => translations.find((t) => t.code === selectedTranslation) ?? null,
    [translations, selectedTranslation],
  );

  const handleSelectBook = (book: BibleBookMeta) => {
    setSelectedBook(book);
    setChapter(1);
    setVerseStart('');
    setVerseEnd('');
    setSaveMessage(null);
    setDuplicateTarget(null);
  };

  const handleQuickRefSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setQuickRefError(null);
    const parsed = parseBibleReference(quickRefInput);
    if (!parsed) {
      setQuickRefError(
        'Enter a valid canonical reference such as "John 3:16", "Romans 8:28-30", "Psalm 23", "Galatians 5:22-23", or "1 Corinthians 13:4-7".',
      );
      return;
    }
    setSelectedBook(parsed.book);
    setChapter(parsed.chapter);
    setVerseStart(parsed.verseStart ? String(parsed.verseStart) : '');
    setVerseEnd(
      parsed.verseEnd && parsed.verseEnd !== parsed.verseStart
        ? String(parsed.verseEnd)
        : '',
    );
    setQuickRefInput('');
    setSaveMessage(null);
    setDuplicateTarget(null);
  };

  const openBookmarkComposer = () => {
    setShowBookmarkPanel(true);
    setSaveMessage(null);
    setSaveError(null);
    setDuplicateTarget(null);
    if (passage) {
      setManualVerseText(passage.fullText);
    }
  };

  const handleSaveBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);
    setSaveError(null);
    setDuplicateTarget(null);

    const parsed = parseBibleReference(composedReference);
    if (!parsed) {
      setSaveError('Please select a valid chapter and verse range.');
      return;
    }

    const textToSave = manualVerseText.trim() || passage?.fullText || null;

    setSavingBookmark(true);
    try {
      await bibleRepository.createBookmark({
        collectionId: targetCollectionId || null,
        referenceText: parsed.formatted,
        book: parsed.book.name,
        chapter: parsed.chapter,
        verseStart: parsed.verseStart,
        verseEnd: parsed.verseEnd,
        translationCode: selectedTranslation,
        verseText: textToSave,
        personalNote: personalNote.trim() || null,
        linkedServiceId: linkedServiceId || null,
      });
      setPersonalNote('');
      setLinkedServiceId('');
      setShowBookmarkPanel(false);
      setSaveMessage(`Bookmarked ${parsed.formatted} (${selectedTranslation}).`);
      await loadBibleData();
    } catch (err) {
      if (err instanceof DuplicateBookmarkError) {
        setDuplicateTarget(err.existingBookmark);
        setSaveError(err.message);
      } else {
        setSaveError(err instanceof Error ? err.message : 'Unable to save bookmark.');
      }
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleUpdateExistingBookmark = async () => {
    if (!duplicateTarget) return;
    setSavingBookmark(true);
    try {
      await bibleRepository.updateBookmark(duplicateTarget.id, {
        collectionId: targetCollectionId || null,
        verseText: manualVerseText.trim() || passage?.fullText || duplicateTarget.verseText,
        personalNote: personalNote.trim() || duplicateTarget.personalNote,
        linkedServiceId: linkedServiceId || duplicateTarget.linkedServiceId,
      });
      setDuplicateTarget(null);
      setSaveError(null);
      setShowBookmarkPanel(false);
      setSaveMessage(
        `Updated existing bookmark for ${duplicateTarget.referenceText} (${duplicateTarget.translationCode}).`,
      );
      await loadBibleData();
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    setCollectionError(null);
    const trimmed = newCollectionName.trim();
    if (trimmed.length < 2) {
      setCollectionError('Collection name must be at least 2 characters.');
      return;
    }
    try {
      const created = await bibleRepository.createCollection({
        name: trimmed,
        description: null,
      });
      setNewCollectionName('');
      setTargetCollectionId(created.id);
      await loadBibleData();
    } catch (err) {
      setCollectionError(
        err instanceof Error ? err.message : 'Unable to create collection.',
      );
    }
  };

  const handleDeleteBookmark = async () => {
    if (!deleteBookmarkTarget) return;
    await bibleRepository.deleteBookmark(deleteBookmarkTarget.id);
    setDeleteBookmarkTarget(null);
    await loadBibleData();
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif-journal text-3xl font-medium tracking-tight text-[var(--selah-ink)]">
            Bible
          </h1>
          <p className="text-sm text-[var(--selah-ink-secondary)]">
            Retrieve passages, browse books and chapters, and organize verse bookmarks.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
          <label htmlFor="bible-translation-select" className="sr-only">
            Bible Translation
          </label>
          <select
            id="bible-translation-select"
            value={selectedTranslation}
            onChange={(e) => {
              setSelectedTranslation(e.target.value);
              setSaveMessage(null);
              setDuplicateTarget(null);
            }}
            className="w-full sm:w-auto max-w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-sm font-medium text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
          >
            {translations.map((t) => (
              <option key={t.code} value={t.code}>
                {t.code} — {t.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Translation licensing info */}
      {currentTranslationObj && (
        <div className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] px-4 py-3 text-xs text-[var(--selah-ink-secondary)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span>
            <strong className="font-medium text-[var(--selah-ink)]">
              {currentTranslationObj.name} ({currentTranslationObj.code})
            </strong>{' '}
            · {currentTranslationObj.sourceAttribution}
          </span>
          <span>
            {currentTranslationObj.isOfflinePermitted
              ? 'Public domain · Available offline (no internet required)'
              : 'Copyrighted · Reference selection & manual text entry only'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[0.95fr_1.25fr] gap-6 lg:gap-8 items-start">
        {/* Left Column: Reference Jump, Book/Chapter/Verse Selector */}
        <div className="space-y-6 min-w-0">
          <form onSubmit={handleQuickRefSubmit} className="space-y-2">
            <label
              htmlFor="quick-ref-input"
              className="block text-sm font-medium text-[var(--selah-ink)]"
            >
              Jump to Reference
            </label>
            <div className="flex gap-2">
              <input
                id="quick-ref-input"
                type="text"
                value={quickRefInput}
                onChange={(e) => setQuickRefInput(e.target.value)}
                placeholder="e.g., John 3:16, Romans 8:28-30, Psalm 23"
                className="flex-1 min-h-[46px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-sm text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/75 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
              />
              <button
                type="submit"
                className="min-h-[46px] px-4 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-sm font-medium transition-colors whitespace-nowrap"
              >
                Open
              </button>
            </div>
            {quickRefError && (
              <p className="text-xs text-[var(--selah-danger)]">{quickRefError}</p>
            )}
          </form>

          {/* Book, Chapter & Verse Picker */}
          <section className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-serif-journal text-lg font-medium text-[var(--selah-ink)]">
                Books of the Bible
              </h2>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--selah-subtle)]/70">
                {(['ALL', 'OT', 'NT'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTestamentFilter(tab)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      testamentFilter === tab
                        ? 'bg-[var(--selah-surface)] text-[var(--selah-ink)]'
                        : 'text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)]'
                    }`}
                  >
                    {tab === 'ALL' ? 'All 66' : tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search
                className="w-4 h-4 text-[var(--selah-ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={bookSearch}
                onChange={(e) => setBookSearch(e.target.value)}
                placeholder="Filter Bible books..."
                aria-label="Filter Bible books"
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
              />
            </div>

            <div className="max-h-52 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5 pr-1">
              {filteredBooks.map((book) => {
                const active = book.order === selectedBook.order;
                return (
                  <button
                    key={book.order}
                    type="button"
                    onClick={() => handleSelectBook(book)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-lg text-left text-xs font-medium transition-colors truncate ${
                      active
                        ? 'bg-[var(--selah-sage)] text-[var(--selah-sage-ink)]'
                        : 'hover:bg-[var(--selah-subtle)]/70 text-[var(--selah-ink)]'
                    }`}
                  >
                    {book.name}
                  </button>
                );
              })}
            </div>

            {/* Chapter & Available Verse Number Selectors */}
            <div className="pt-3 border-t border-[var(--selah-border)] grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="bible-chapter-select"
                  className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                >
                  Chapter (1–{selectedBook.chapters})
                </label>
                <select
                  id="bible-chapter-select"
                  value={chapter}
                  onChange={(e) => {
                    setChapter(Number(e.target.value));
                    setVerseStart('');
                    setVerseEnd('');
                    setSaveMessage(null);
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
                  htmlFor="bible-verse-start"
                  className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                >
                  Start Verse
                </label>
                {availableVerses.length > 0 ? (
                  <select
                    id="bible-verse-start"
                    value={verseStart}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setVerseStart(nextStart);
                      if (!nextStart) {
                        setVerseEnd('');
                      } else if (verseEnd && Number(verseEnd) < Number(nextStart)) {
                        setVerseEnd('');
                      }
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] tabular-nums"
                  >
                    <option value="">All ({availableVerses.length})</option>
                    {availableVerses.map((v) => (
                      <option key={v} value={String(v)}>
                        {v}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="bible-verse-start"
                    type="number"
                    min={1}
                    max={176}
                    value={verseStart}
                    onChange={(e) => setVerseStart(e.target.value)}
                    placeholder="All"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] tabular-nums"
                  />
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="bible-verse-end"
                  className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                >
                  End Verse
                </label>
                {availableVerses.length > 0 ? (
                  <select
                    id="bible-verse-end"
                    value={verseEnd}
                    disabled={!verseStart}
                    onChange={(e) => setVerseEnd(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] tabular-nums disabled:opacity-50"
                  >
                    <option value="">Single</option>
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
                    id="bible-verse-end"
                    type="number"
                    min={1}
                    max={176}
                    disabled={!verseStart}
                    value={verseEnd}
                    onChange={(e) => setVerseEnd(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] tabular-nums disabled:opacity-50"
                  />
                )}
              </div>
            </div>
          </section>

          {/* Collections Filter & Quick Create */}
          <section className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif-journal text-lg font-medium text-[var(--selah-ink)]">
                Verse Collections
              </h2>
              <span className="text-xs text-[var(--selah-ink-secondary)] tabular-nums">
                {collections.length} collections
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveCollectionId('ALL')}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  activeCollectionId === 'ALL'
                    ? 'bg-[var(--selah-sage)] text-[var(--selah-sage-ink)]'
                    : 'bg-[var(--selah-subtle)]/60 text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]'
                }`}
              >
                All Bookmarks
              </button>
              {collections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setActiveCollectionId(col.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    activeCollectionId === col.id
                      ? 'bg-[var(--selah-sage)] text-[var(--selah-sage-ink)]'
                      : 'bg-[var(--selah-subtle)]/60 text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]'
                  }`}
                >
                  {col.name} ({col.bookmarkCount ?? 0})
                </button>
              ))}
            </div>

            <form onSubmit={handleCreateCollection} className="pt-2 flex gap-2">
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder="New collection name..."
                aria-label="New collection name"
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
              />
              <button
                type="submit"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
              >
                <FolderPlus className="w-4 h-4" aria-hidden="true" />
                <span>Add</span>
              </button>
            </form>
            {collectionError && (
              <p className="text-xs text-[var(--selah-danger)]">{collectionError}</p>
            )}
          </section>
        </div>

        {/* Right Column: Retrieved Passage Reader, Bookmark Composer & Saved Bookmarks */}
        <div className="space-y-6">
          <ScripturePassageView
            reference={composedReference}
            translationCode={selectedTranslation}
            passage={passage}
            loading={loadingPassage}
            error={passageError}
            isOfflineError={isOfflineError}
            isUnsupportedTranslation={isUnsupportedTranslation}
            onRetry={() => void fetchSelectedPassage()}
            onManualEntry={() => {
              setShowManualEntry(true);
              openBookmarkComposer();
            }}
            actions={
              <button
                type="button"
                onClick={openBookmarkComposer}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bookmark</span>
              </button>
            }
          />

          {saveMessage && (
            <div className="rounded-xl border border-[var(--selah-sage)]/30 bg-[var(--selah-sage-soft)] px-4 py-3 text-xs text-[var(--selah-ink)]">
              {saveMessage}
            </div>
          )}

          {/* Bookmark Form (Manual Fallback or Retrieved Passage Saving) */}
          {(showBookmarkPanel || showManualEntry) && (
            <form
              onSubmit={handleSaveBookmark}
              className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif-journal text-lg font-medium text-[var(--selah-ink)]">
                  Save {composedReference} ({selectedTranslation})
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowBookmarkPanel(false);
                    setShowManualEntry(false);
                  }}
                  className="text-xs text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)]"
                >
                  Close
                </button>
              </div>

              {saveError && (
                <div className="rounded-xl border border-[var(--selah-danger)]/30 bg-[var(--selah-danger-soft)] p-3 text-xs text-[var(--selah-danger)] space-y-2">
                  <p>{saveError}</p>
                  {duplicateTarget && (
                    <button
                      type="button"
                      onClick={() => void handleUpdateExistingBookmark()}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--selah-surface)] border border-[var(--selah-border)] text-[var(--selah-ink)] font-medium"
                    >
                      Update Existing Bookmark Instead
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="bookmark-collection"
                    className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                  >
                    Collection
                  </label>
                  <select
                    id="bookmark-collection"
                    value={targetCollectionId}
                    onChange={(e) => setTargetCollectionId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)]"
                  >
                    <option value="">Uncategorized</option>
                    {collections.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="bookmark-linked-sermon"
                    className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                  >
                    Link to Sermon (Optional)
                  </label>
                  <select
                    id="bookmark-linked-sermon"
                    value={linkedServiceId}
                    onChange={(e) => setLinkedServiceId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)]"
                  >
                    <option value="">None</option>
                    {sermons.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title.trim() || 'Untitled'} ({formatServiceDate(s.serviceDate)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bookmark-verse-text"
                  className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                >
                  Passage Text
                </label>
                <textarea
                  id="bookmark-verse-text"
                  rows={4}
                  value={manualVerseText}
                  onChange={(e) => setManualVerseText(e.target.value)}
                  placeholder="Retrieved verse text or manual transcription..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] font-serif-journal text-sm leading-relaxed text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bookmark-personal-note"
                  className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                >
                  Personal Annotation
                </label>
                <textarea
                  id="bookmark-personal-note"
                  rows={2}
                  value={personalNote}
                  onChange={(e) => setPersonalNote(e.target.value)}
                  placeholder="Why this passage stood out to you..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
                />
              </div>

              <button
                type="submit"
                disabled={savingBookmark}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] disabled:opacity-60 text-[var(--selah-sage-ink)] text-sm font-medium transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{savingBookmark ? 'Saving...' : 'Save Bookmark'}</span>
              </button>
            </form>
          )}

          {/* Saved Bookmarks */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
                Saved Passages
              </h2>
              <span className="text-xs text-[var(--selah-ink-secondary)] tabular-nums">
                {bookmarks.length} {bookmarks.length === 1 ? 'passage' : 'passages'}
              </span>
            </div>

            {bookmarks.length === 0 ? (
              <EmptyState
                icon={<Bookmark className="w-5 h-5" />}
                title="No bookmarked passages here"
                description="Select a passage above and tap Bookmark to preserve it in this collection."
              />
            ) : (
              <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] divide-y divide-[var(--selah-border)]">
                {bookmarks.map((bm) => (
                  <div key={bm.id} className="p-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <h3 className="font-serif-journal text-lg font-medium text-[var(--selah-ink)] flex items-center gap-2">
                          <BookOpen
                            className="w-4 h-4 text-[var(--selah-ink-muted)] shrink-0"
                            aria-hidden="true"
                          />
                          <span>{bm.referenceText}</span>
                        </h3>
                        <p className="text-xs text-[var(--selah-ink-secondary)]">
                          {bm.translationCode}
                          {bm.collectionName ? ` · ${bm.collectionName}` : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setDeleteBookmarkTarget(bm)}
                        aria-label={`Remove ${bm.referenceText}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {bm.verseText && (
                      <p className="font-serif-journal text-sm text-[var(--selah-ink)] leading-relaxed">
                        {bm.verseText}
                      </p>
                    )}

                    {bm.personalNote && (
                      <p className="text-xs text-[var(--selah-ink-secondary)] leading-relaxed">
                        Note: {bm.personalNote}
                      </p>
                    )}

                    {bm.linkedServiceId && (
                      <div className="pt-1">
                        <Link
                          to={`/sermons/${bm.linkedServiceId}`}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--selah-sage)] dark:text-[#9EC1A8] hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            Open sermon: {bm.linkedServiceTitle?.trim() || 'Untitled'}
                            {bm.linkedServiceDate
                              ? ` (${formatServiceDate(bm.linkedServiceDate)})`
                              : ''}
                          </span>
                        </Link>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={deleteBookmarkTarget !== null}
        title="Remove bookmark?"
        description={`Remove "${deleteBookmarkTarget?.referenceText}" from your saved passages?`}
        confirmLabel="Remove"
        destructive
        onConfirm={() => void handleDeleteBookmark()}
        onCancel={() => setDeleteBookmarkTarget(null)}
      />
    </div>
  );
}
