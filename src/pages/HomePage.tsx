import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  FileEdit,
  NotebookPen,
  Plus,
  Search,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { bibleRepository } from '../repositories/bibleRepository';
import { serviceRepository } from '../repositories/serviceRepository';
import type { ServiceRecord, VerseBookmark } from '../types/domain';
import {
  formatJournalHeaderDate,
  formatServiceDate,
  getGreetingMessage,
} from '../utils/date';

export function HomePage() {
  const navigate = useNavigate();
  const [recentSermons, setRecentSermons] = useState<ServiceRecord[]>([]);
  const [drafts, setDrafts] = useState<ServiceRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<VerseBookmark[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHomeData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [recentRes, draftsRes, bookmarksRes] = await Promise.all([
        serviceRepository.getRecent(5),
        serviceRepository.getDrafts(4),
        bibleRepository.listBookmarks(null, 4),
      ]);
      setRecentSermons(recentRes);
      setDrafts(draftsRes);
      setBookmarks(bookmarksRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load journal summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHomeData();
  }, [loadHomeData]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      navigate(`/sermons?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/sermons');
    }
  };

  return (
    <div className="space-y-8">
      {/* Quiet Journal Greeting & Primary Action */}
      <header className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-sm text-[var(--selah-ink-secondary)]">
              {formatJournalHeaderDate()}
            </p>
            <h1 className="font-serif-journal text-3xl sm:text-4xl font-medium tracking-tight text-[var(--selah-ink)] text-balance">
              {getGreetingMessage()}
            </h1>
          </div>

          <Link
            to="/sermons/new"
            className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>New Service Notes</span>
          </Link>
        </div>

        {/* Search Shortcut */}
        <form onSubmit={handleSearchSubmit} className="relative">
          <Search
            className="w-4 h-4 text-[var(--selah-ink-secondary)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved sermons, preachers, or notes..."
            aria-label="Search sermons"
            className="w-full min-h-[48px] pl-11 pr-24 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-sm text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/80 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
          />
          <button
            type="submit"
            className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] px-3 rounded-lg text-xs font-medium text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] transition-colors"
          >
            Search
          </button>
        </form>
      </header>

      {error && (
        <div className="rounded-xl border border-[var(--selah-danger)]/30 bg-[var(--selah-danger-soft)] px-4 py-3 text-sm text-[var(--selah-danger)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-24 rounded-2xl bg-[var(--selah-surface)] border border-[var(--selah-border)] animate-pulse" />
          <div className="h-36 rounded-2xl bg-[var(--selah-surface)] border border-[var(--selah-border)] animate-pulse" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-8 items-start">
          {/* Left Column: Drafts & Recently Saved Sermons */}
          <div className="space-y-8">
            {drafts.length > 0 && (
              <section aria-labelledby="saved-drafts-heading" className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h2
                    id="saved-drafts-heading"
                    className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
                  >
                    Saved Drafts
                  </h2>
                  <Link
                    to="/sermons?filter=drafts"
                    className="text-xs font-medium text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] transition-colors whitespace-nowrap"
                  >
                    View all drafts
                  </Link>
                </div>

                <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] divide-y divide-[var(--selah-border)]">
                  {drafts.map((draft) => (
                    <Link
                      key={draft.id}
                      to={`/sermons/${draft.id}/edit`}
                      className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-[var(--selah-subtle)]/40 transition-colors first:rounded-t-2xl last:rounded-b-2xl"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-base font-medium text-[var(--selah-ink)] truncate">
                          {draft.title.trim() || 'Untitled Service Note'}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--selah-ink-secondary)]">
                          <span>Draft</span>
                          <span aria-hidden="true">·</span>
                          <span>{draft.serviceType}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatServiceDate(draft.serviceDate)}
                          </span>
                          {draft.preacherName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{draft.preacherName}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--selah-sage)] dark:text-[#9EC1A8] shrink-0 whitespace-nowrap">
                        <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Resume</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <section aria-labelledby="recent-sermons-heading" className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h2
                  id="recent-sermons-heading"
                  className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
                >
                  Recently Saved Sermons
                </h2>
                <Link
                  to="/sermons"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] transition-colors whitespace-nowrap"
                >
                  <span>All sermons</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              {recentSermons.length === 0 ? (
                <EmptyState
                  icon={<NotebookPen className="w-5 h-5" />}
                  title="Your journal is ready"
                  description="Begin recording Sunday worship messages, Bible studies, or personal reflections. Everything stays privately on your device."
                  action={
                    <Link
                      to="/sermons/new"
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-sm font-medium transition-colors"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Start First Service Note</span>
                    </Link>
                  }
                />
              ) : (
                <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] divide-y divide-[var(--selah-border)]">
                  {recentSermons.map((sermon) => (
                    <Link
                      key={sermon.id}
                      to={`/sermons/${sermon.id}`}
                      className="block px-5 py-4 hover:bg-[var(--selah-subtle)]/40 transition-colors first:rounded-t-2xl last:rounded-b-2xl space-y-1.5"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="font-serif-journal text-lg font-medium text-[var(--selah-ink)] truncate">
                          {sermon.title.trim() || 'Untitled Sermon'}
                        </h3>
                        <span className="text-xs text-[var(--selah-ink-secondary)] tabular-nums shrink-0">
                          {formatServiceDate(sermon.serviceDate)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--selah-ink-secondary)]">
                        <span>{sermon.serviceType}</span>
                        {sermon.preacherName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{sermon.preacherName}</span>
                          </>
                        )}
                        {sermon.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{sermon.location}</span>
                          </>
                        )}
                      </div>

                      {sermon.summaryNotes.trim() && (
                        <p className="text-sm text-[var(--selah-ink-secondary)] line-clamp-2 leading-relaxed pt-0.5">
                          {sermon.summaryNotes.trim()}
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Quick Access to Bible Bookmarks */}
          <section aria-labelledby="bible-bookmarks-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="bible-bookmarks-heading"
                className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
              >
                Bible Bookmarks
              </h2>
              <Link
                to="/bible"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] transition-colors whitespace-nowrap"
              >
                <span>Open Bible</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {bookmarks.length === 0 ? (
              <EmptyState
                icon={<Bookmark className="w-5 h-5" />}
                title="No saved passages yet"
                description="Save scripture references and personal notes in the Bible section for quick reflection."
                action={
                  <Link
                    to="/bible"
                    className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)] transition-colors"
                  >
                    Browse Bible Books
                  </Link>
                }
              />
            ) : (
              <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] divide-y divide-[var(--selah-border)]">
                {bookmarks.map((bm) => (
                  <Link
                    key={bm.id}
                    to="/bible"
                    className="block px-5 py-4 hover:bg-[var(--selah-subtle)]/40 transition-colors first:rounded-t-2xl last:rounded-b-2xl space-y-1.5"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="font-serif-journal text-base font-medium text-[var(--selah-ink)]">
                        {bm.referenceText}
                      </span>
                      <span className="text-xs text-[var(--selah-ink-secondary)] shrink-0">
                        {bm.translationCode}
                        {bm.collectionName ? ` · ${bm.collectionName}` : ''}
                      </span>
                    </div>
                    {bm.verseText && (
                      <p className="text-sm text-[var(--selah-ink-secondary)] line-clamp-2 leading-relaxed">
                        {bm.verseText}
                      </p>
                    )}
                    {bm.personalNote && (
                      <p className="text-xs text-[var(--selah-ink-muted)] line-clamp-1">
                        Note: {bm.personalNote}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
