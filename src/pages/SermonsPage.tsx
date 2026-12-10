import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownUp,
  BookOpenText,
  Edit3,
  Filter,
  NotebookPen,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { Toast, type ToastMessage } from '../components/Toast';
import { preacherRepository } from '../repositories/preacherRepository';
import { serviceRepository } from '../repositories/serviceRepository';
import {
  SERVICE_TYPES,
  type PreacherWithCount,
  type ServiceFilters,
  type ServiceRecord,
  type ServiceType,
} from '../types/domain';
import { formatServiceDate } from '../utils/date';

export function SermonsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const initialDraftFilter =
    searchParams.get('filter') === 'drafts'
      ? 'drafts'
      : searchParams.get('filter') === 'saved'
        ? 'saved'
        : 'all';

  const [search, setSearch] = useState(initialQuery);
  const [draftFilter, setDraftFilter] = useState<'all' | 'saved' | 'drafts'>(
    initialDraftFilter,
  );
  const [serviceType, setServiceType] = useState<ServiceType | 'ALL'>('ALL');
  const [preacherId, setPreacherId] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [showFilters, setShowFilters] = useState(false);

  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [deletedServices, setDeletedServices] = useState<ServiceRecord[]>([]);
  const [showingDeleted, setShowingDeleted] = useState(false);
  const [preachers, setPreachers] = useState<PreacherWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ServiceRecord | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const loadPreachers = useCallback(async () => {
    try {
      const list = await preacherRepository.list();
      setPreachers(list);
    } catch {
      // Non-blocking for main sermon list
    }
  }, []);

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const filters: ServiceFilters = {
        search,
        draftFilter,
        serviceType,
        preacherId,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        sortOrder,
      };
      const [rows, deletedRows] = await Promise.all([
        serviceRepository.list(filters),
        serviceRepository.listDeleted(),
      ]);
      setServices(rows);
      setDeletedServices(deletedRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sermon history.');
    } finally {
      setLoading(false);
    }
  }, [search, draftFilter, serviceType, preacherId, dateFrom, dateTo, sortOrder]);

  useEffect(() => {
    void loadPreachers();
  }, [loadPreachers]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadServices();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadServices]);

  const activeFilterCount =
    (serviceType !== 'ALL' ? 1 : 0) +
    (preacherId !== 'ALL' ? 1 : 0) +
    (dateFrom ? 1 : 0) +
    (dateTo ? 1 : 0);

  const clearAllFilters = () => {
    setSearch('');
    setDraftFilter('all');
    setServiceType('ALL');
    setPreacherId('ALL');
    setDateFrom('');
    setDateTo('');
    setSearchParams({});
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await serviceRepository.softDelete(target.id);
      await loadServices();
      setToast({
        id: target.id,
        text: `Moved "${target.title.trim() || 'Untitled Sermon'}" to recently deleted.`,
        actionLabel: 'Undo',
        onAction: async () => {
          await serviceRepository.restore(target.id);
          await loadServices();
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete sermon.');
    }
  };

  const handleRestoreDeleted = async (item: ServiceRecord) => {
    try {
      await serviceRepository.restore(item.id);
      await loadServices();
      setToast({
        id: `restore-${item.id}`,
        text: `Restored "${item.title.trim() || 'Untitled Sermon'}" to your sermon history.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore sermon.');
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif-journal text-3xl font-medium tracking-tight text-[var(--selah-ink)]">
            Sermons
          </h1>
          <p className="text-sm text-[var(--selah-ink-secondary)]">
            Your recorded messages, drafts, and church service notes.
          </p>
        </div>

        <Link
          to="/sermons/new"
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>New Service Notes</span>
        </Link>
      </header>

      {/* Search & Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-[var(--selah-ink-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, preacher, notes, scriptures, or slide text..."
              aria-label="Search sermon records"
              className="w-full min-h-[46px] pl-10 pr-10 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-sm text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/80 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`min-h-[46px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap ${
                showFilters || activeFilterCount > 0
                  ? 'border-[var(--selah-sage)] bg-[var(--selah-sage-soft)] text-[var(--selah-sage)] dark:text-[#9EC1A8]'
                  : 'border-[var(--selah-border)] bg-[var(--selah-surface)] text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]/60'
              }`}
            >
              <Filter className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
              className="min-h-[46px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)]/60 text-sm font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
            >
              <ArrowDownUp className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}</span>
            </button>
          </div>
        </div>

        {/* Status Segmented Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter by draft status"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--selah-subtle)]/70"
          >
            {(
              [
                { key: 'all', label: 'All Entries' },
                { key: 'saved', label: 'Saved' },
                { key: 'drafts', label: 'Drafts' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={!showingDeleted && draftFilter === tab.key}
                onClick={() => {
                  setShowingDeleted(false);
                  setDraftFilter(tab.key);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  !showingDeleted && draftFilter === tab.key
                    ? 'bg-[var(--selah-surface)] text-[var(--selah-ink)] shadow-xs'
                    : 'text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
            {deletedServices.length > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={showingDeleted}
                onClick={() => setShowingDeleted(true)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  showingDeleted
                    ? 'bg-[var(--selah-surface)] text-[var(--selah-ink)] shadow-xs'
                    : 'text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)]'
                }`}
              >
                Recently Deleted ({deletedServices.length})
              </button>
            )}
          </div>

          <p className="text-xs text-[var(--selah-ink-secondary)] tabular-nums">
            {showingDeleted
              ? `${deletedServices.length} deleted ${deletedServices.length === 1 ? 'entry' : 'entries'}`
              : `${services.length} ${services.length === 1 ? 'entry' : 'entries'}`}
          </p>
        </div>

        {/* Expandable Filter Panel */}
        {showFilters && (
          <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="filter-service-type"
                  className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                >
                  Service Type
                </label>
                <select
                  id="filter-service-type"
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value as ServiceType | 'ALL')}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                >
                  <option value="ALL">All Service Types</option>
                  {SERVICE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="filter-preacher"
                  className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                >
                  Preacher
                </label>
                <select
                  id="filter-preacher"
                  value={preacherId}
                  onChange={(e) => setPreacherId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                >
                  <option value="ALL">All Preachers</option>
                  {preachers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="filter-date-from"
                  className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                >
                  From Date
                </label>
                <input
                  id="filter-date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="filter-date-to"
                  className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
                >
                  To Date
                </label>
                <input
                  id="filter-date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                />
              </div>
            </div>

            {activeFilterCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] transition-colors"
                >
                  Reset all filters
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--selah-danger)]/30 bg-[var(--selah-danger-soft)] px-4 py-3 text-sm text-[var(--selah-danger)]">
          {error}
        </div>
      )}

      {/* Results List */}
      {showingDeleted ? (
        deletedServices.length === 0 ? (
          <EmptyState
            icon={<Trash2 className="w-5 h-5" />}
            title="No recently deleted sermons"
            description="Deleted sermon entries appear here until permanently removed in Settings."
            action={
              <button
                type="button"
                onClick={() => setShowingDeleted(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)]"
              >
                View All Sermons
              </button>
            }
          />
        ) : (
          <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] divide-y divide-[var(--selah-border)]">
            {deletedServices.map((item) => (
              <div
                key={item.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
                    {item.title.trim() || 'Untitled Service Note'}
                  </h2>
                  <p className="text-xs text-[var(--selah-ink-secondary)] tabular-nums">
                    {formatServiceDate(item.serviceDate)} · {item.serviceType}
                    {item.preacherName ? ` · ${item.preacherName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRestoreDeleted(item)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)] whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Restore Sermon</span>
                </button>
              </div>
            ))}
          </div>
        )
      ) : loading ? (
        <div className="space-y-3">
          <div className="h-24 rounded-2xl bg-[var(--selah-surface)] border border-[var(--selah-border)] animate-pulse" />
          <div className="h-24 rounded-2xl bg-[var(--selah-surface)] border border-[var(--selah-border)] animate-pulse" />
        </div>
      ) : services.length === 0 ? (
        <EmptyState
          icon={<NotebookPen className="w-5 h-5" />}
          title={
            search || activeFilterCount > 0 || draftFilter !== 'all'
              ? 'No matching sermons found'
              : 'No sermon notes saved yet'
          }
          description={
            search || activeFilterCount > 0 || draftFilter !== 'all'
              ? 'Try clearing one of your filters or adjusting your search terms.'
              : 'Record your first church service or Bible study to start building your personal archive.'
          }
          action={
            search || activeFilterCount > 0 || draftFilter !== 'all' ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)] transition-colors"
              >
                Clear Filters
              </button>
            ) : (
              <Link
                to="/sermons/new"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-sm font-medium transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>New Service Notes</span>
              </Link>
            )
          }
        />
      ) : (
        <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] divide-y divide-[var(--selah-border)]">
          {services.map((sermon) => (
            <article
              key={sermon.id}
              className="p-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 hover:bg-[var(--selah-subtle)]/25 transition-colors first:rounded-t-2xl last:rounded-b-2xl"
            >
              <Link
                to={sermon.isDraft ? `/sermons/${sermon.id}/edit` : `/sermons/${sermon.id}`}
                className="flex-1 min-w-0 space-y-1.5"
              >
                <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)] leading-snug">
                  {sermon.title.trim() || 'Untitled Service Note'}
                </h2>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--selah-ink-secondary)]">
                  {sermon.isDraft && (
                    <>
                      <span className="font-medium text-[var(--selah-warning)]">Draft</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="tabular-nums">{formatServiceDate(sermon.serviceDate)}</span>
                  <span aria-hidden="true">·</span>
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
                  <p className="text-sm text-[var(--selah-ink-secondary)] line-clamp-2 leading-relaxed pt-1">
                    {sermon.summaryNotes.trim()}
                  </p>
                )}
              </Link>

              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                {!sermon.isDraft && (
                  <Link
                    to={`/sermons/${sermon.id}`}
                    aria-label={`Read ${sermon.title || 'sermon'}`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
                  >
                    <BookOpenText className="w-4 h-4" aria-hidden="true" />
                    <span>Read</span>
                  </Link>
                )}
                <Link
                  to={`/sermons/${sermon.id}/edit`}
                  aria-label={`Edit ${sermon.title || 'sermon'}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
                >
                  <Edit3 className="w-4 h-4" aria-hidden="true" />
                  <span>{sermon.isDraft ? 'Resume' : 'Edit'}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(sermon)}
                  aria-label={`Delete ${sermon.title || 'sermon'}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)] transition-colors"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete sermon note?"
        description={`"${deleteTarget?.title.trim() || 'Untitled Service Note'}" will be moved to Recently Deleted in Settings, where you can restore it later.`}
        confirmLabel="Move to Trash"
        destructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
