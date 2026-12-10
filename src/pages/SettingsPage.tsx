import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Database,
  Download,
  Edit2,
  FileArchive,
  FolderPlus,
  Monitor,
  Moon,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { useDatabaseContext } from '../app/DatabaseProvider';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PreacherModal } from '../components/PreacherModal';
import { bibleRepository } from '../repositories/bibleRepository';
import { preacherRepository } from '../repositories/preacherRepository';
import { serviceRepository } from '../repositories/serviceRepository';
import { settingsRepository } from '../repositories/settingsRepository';
import {
  backupService,
  type BackupInspectionResult,
  type CreatedBackupArchive,
} from '../services/backup/backupService';
import { filesystemService } from '../services/files/filesystemService';
import { getPlatformCapabilities } from '../services/platform/platformService';
import type {
  DatabaseStorageInfo,
  Preacher,
  PreacherWithCount,
  ServiceRecord,
  ThemeMode,
  TranslationRecord,
  VerseCollection,
} from '../types/domain';
import { formatBytes, formatServiceDate, formatShortTime } from '../utils/date';

function formatBackupTimestamp(iso: string): string {
  const datePart = formatServiceDate(iso.slice(0, 10));
  const timePart = formatShortTime(iso);
  return timePart ? `${datePart} · ${timePart}` : datePart;
}

export function SettingsPage() {
  const {
    preferences,
    setThemePreference,
    setDefaultTranslationPreference,
    refreshPreferences,
  } = useDatabaseContext();

  const [translations, setTranslations] = useState<TranslationRecord[]>([]);
  const [preachers, setPreachers] = useState<PreacherWithCount[]>([]);
  const [collections, setCollections] = useState<VerseCollection[]>([]);
  const [deletedServices, setDeletedServices] = useState<ServiceRecord[]>([]);
  const [storageInfo, setStorageInfo] = useState<DatabaseStorageInfo | null>(null);

  const [backupBusy, setBackupBusy] = useState<'creating' | 'inspecting' | 'restoring' | null>(
    null,
  );
  const [backupStatus, setBackupStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [lastCreatedArchive, setLastCreatedArchive] = useState<CreatedBackupArchive | null>(
    null,
  );
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    inspection: BackupInspectionResult;
  } | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const [preacherModalOpen, setPreacherModalOpen] = useState(false);
  const [editingPreacher, setEditingPreacher] = useState<Preacher | null>(null);
  const [deletePreacherTarget, setDeletePreacherTarget] =
    useState<PreacherWithCount | null>(null);

  const [newCollectionName, setNewCollectionName] = useState('');
  const [editingCollectionId, setEditingCollectionId] = useState<string | null>(null);
  const [editingCollectionName, setEditingCollectionName] = useState('');
  const [deleteCollectionTarget, setDeleteCollectionTarget] =
    useState<VerseCollection | null>(null);
  const [collectionError, setCollectionError] = useState<string | null>(null);

  const [purgeTarget, setPurgeTarget] = useState<ServiceRecord | null>(null);

  const platformCaps = getPlatformCapabilities();

  const loadSettingsData = useCallback(async () => {
    const [trans, preach, cols, deleted, stats] = await Promise.all([
      bibleRepository.listTranslations(),
      preacherRepository.list(),
      bibleRepository.listCollections(),
      serviceRepository.listDeleted(),
      settingsRepository.getStorageInfo(),
    ]);
    setTranslations(trans);
    setPreachers(preach);
    setCollections(cols);
    setDeletedServices(deleted);
    setStorageInfo(stats);
  }, []);

  useEffect(() => {
    void loadSettingsData();
  }, [loadSettingsData]);

  const handleDeletePreacher = async () => {
    if (!deletePreacherTarget) return;
    await preacherRepository.softDelete(deletePreacherTarget.id);
    setDeletePreacherTarget(null);
    await loadSettingsData();
  };

  const handleAddCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    setCollectionError(null);
    const trimmed = newCollectionName.trim();
    if (trimmed.length < 2) {
      setCollectionError('Collection name must be at least 2 characters.');
      return;
    }
    try {
      await bibleRepository.createCollection({ name: trimmed, description: null });
      setNewCollectionName('');
      await loadSettingsData();
    } catch (err) {
      setCollectionError(
        err instanceof Error ? err.message : 'Unable to create collection.',
      );
    }
  };

  const handleRenameCollection = async (col: VerseCollection) => {
    const trimmed = editingCollectionName.trim();
    if (trimmed.length < 2) return;
    await bibleRepository.updateCollection(col.id, {
      name: trimmed,
      description: col.description,
    });
    setEditingCollectionId(null);
    setEditingCollectionName('');
    await loadSettingsData();
  };

  const handleDeleteCollection = async () => {
    if (!deleteCollectionTarget) return;
    await bibleRepository.deleteCollection(deleteCollectionTarget.id);
    setDeleteCollectionTarget(null);
    await loadSettingsData();
  };

  const handleRestoreSermon = async (id: string) => {
    await serviceRepository.restore(id);
    await loadSettingsData();
  };

  const handlePurgeSermon = async () => {
    if (!purgeTarget) return;
    await serviceRepository.purgePermanently(purgeTarget.id);
    setPurgeTarget(null);
    await loadSettingsData();
  };

  const handleCreateBackup = async () => {
    setBackupBusy('creating');
    setBackupStatus(null);
    try {
      const archive = await backupService.createBackupArchive();
      const saveRes = await filesystemService.saveExportFile(
        archive.fileName,
        archive.bytes,
        'application/zip',
      );
      setLastCreatedArchive(archive);
      await loadSettingsData();
      setBackupStatus({
        type: 'success',
        message:
          saveRes.method === 'native'
            ? `Backup saved to Documents/selah_exports/${archive.fileName} (${formatBytes(
                archive.bytes.byteLength,
              )}) with SHA-256 verification.`
            : `Backup "${archive.fileName}" (${formatBytes(
                archive.bytes.byteLength,
              )}) created with SHA-256 checksums for database and ${archive.manifest.counts.slides} slide files.`,
      });
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to create backup archive. Existing data remains untouched.',
      });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleShareLatestBackup = async () => {
    if (!lastCreatedArchive) return;
    setBackupStatus(null);
    try {
      await filesystemService.shareExportFile(
        lastCreatedArchive.fileName,
        lastCreatedArchive.bytes,
        'application/zip',
        'Selah Backup Archive',
      );
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to open share dialog for backup archive.',
      });
    }
  };

  const handleSelectRestoreFile = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBackupBusy('inspecting');
    setBackupStatus(null);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const inspection = await backupService.inspectBackupArchive(bytes);
      setPendingRestore({ fileName: file.name, inspection });
    } catch (err) {
      setBackupStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'The selected backup archive failed validation. Your current journal data was not modified.',
      });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    const target = pendingRestore;
    setBackupBusy('restoring');
    setBackupStatus(null);
    try {
      await backupService.restoreFromBackupArchive(target.inspection);
      setPendingRestore(null);
      await refreshPreferences();
      await loadSettingsData();
      setBackupStatus({
        type: 'success',
        message: `Restored ${target.inspection.manifest.counts.services} sermons, ${target.inspection.manifest.counts.drafts} drafts, and ${target.inspection.manifest.counts.slides} slide photographs from "${target.fileName}".`,
      });
    } catch (err) {
      setPendingRestore(null);
      setBackupStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Restoration failed. Your existing data was rolled back safely.',
      });
    } finally {
      setBackupBusy(null);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <header className="space-y-1">
        <h1 className="font-serif-journal text-3xl font-medium tracking-tight text-[var(--selah-ink)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--selah-ink-secondary)]">
          Appearance, Bible preferences, saved preachers, collections, and local SQLite storage.
        </p>
      </header>

      {/* Appearance & Default Translation */}
      <section className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-6">
        <div className="space-y-3">
          <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
            Appearance
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 'light', label: 'Warm Light', icon: Sun },
                { key: 'dark', label: 'Quiet Dark', icon: Moon },
                { key: 'system', label: 'System', icon: Monitor },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = preferences.theme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => void setThemePreference(key as ThemeMode)}
                  className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[var(--selah-sage)] bg-[var(--selah-sage)] text-[var(--selah-sage-ink)]'
                      : 'border-[var(--selah-border)] bg-[var(--selah-canvas)] text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-5 border-t border-[var(--selah-border)] space-y-2">
          <label
            htmlFor="default-translation-select"
            className="block font-serif-journal text-lg font-medium text-[var(--selah-ink)]"
          >
            Default Bible Translation
          </label>
          <p className="text-xs text-[var(--selah-ink-secondary)]">
            Used when opening the Bible screen or adding scripture references.
          </p>
          <select
            id="default-translation-select"
            value={preferences.defaultTranslation}
            onChange={(e) => void setDefaultTranslationPreference(e.target.value)}
            className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
          >
            {translations.map((t) => (
              <option key={t.code} value={t.code}>
                {t.code} — {t.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Preacher Management */}
      <section className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
              Preacher Management
            </h2>
            <p className="text-xs text-[var(--selah-ink-secondary)]">
              Saved speakers for quick reuse across service entries.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingPreacher(null);
              setPreacherModalOpen(true);
            }}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Add Preacher</span>
          </button>
        </div>

        {preachers.length === 0 ? (
          <p className="text-sm text-[var(--selah-ink-secondary)] py-2">
            No preachers added yet. Add a preacher here or directly while writing service notes.
          </p>
        ) : (
          <div className="divide-y divide-[var(--selah-border)] border-t border-[var(--selah-border)]">
            {preachers.map((preacher) => (
              <div
                key={preacher.id}
                className="py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-[var(--selah-ink)] truncate">
                    {preacher.name}
                  </p>
                  <p className="text-xs text-[var(--selah-ink-secondary)] truncate">
                    {[
                      preacher.roleTitle,
                      preacher.churchOrMinistry,
                      `${preacher.serviceCount} ${preacher.serviceCount === 1 ? 'sermon' : 'sermons'}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPreacher(preacher);
                      setPreacherModalOpen(true);
                    }}
                    aria-label={`Edit ${preacher.name}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletePreacherTarget(preacher)}
                    aria-label={`Remove ${preacher.name}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bible Collection Management */}
      <section className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
            Bible Collections
          </h2>
          <p className="text-xs text-[var(--selah-ink-secondary)]">
            Organize bookmarked verses into personal study themes.
          </p>
        </div>

        <form onSubmit={handleAddCollection} className="flex gap-2">
          <input
            type="text"
            value={newCollectionName}
            onChange={(e) => setNewCollectionName(e.target.value)}
            placeholder="Create new collection..."
            aria-label="Create new verse collection"
            className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
          />
          <button
            type="submit"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" aria-hidden="true" />
            <span>Create</span>
          </button>
        </form>
        {collectionError && (
          <p className="text-xs text-[var(--selah-danger)]">{collectionError}</p>
        )}

        <div className="divide-y divide-[var(--selah-border)] border-t border-[var(--selah-border)]">
          {collections.map((col) => (
            <div
              key={col.id}
              className="py-3 flex items-center justify-between gap-3"
            >
              {editingCollectionId === col.id ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    type="text"
                    value={editingCollectionName}
                    onChange={(e) => setEditingCollectionName(e.target.value)}
                    className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleRenameCollection(col)}
                    className="min-h-[40px] px-3 rounded-lg bg-[var(--selah-sage)] text-[var(--selah-sage-ink)] text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingCollectionId(null)}
                    className="min-h-[40px] px-3 rounded-lg border border-[var(--selah-border)] text-xs font-medium"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--selah-ink)] truncate">
                      {col.name}
                    </p>
                    <p className="text-xs text-[var(--selah-ink-secondary)] tabular-nums">
                      {col.bookmarkCount ?? 0}{' '}
                      {(col.bookmarkCount ?? 0) === 1 ? 'bookmark' : 'bookmarks'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCollectionId(col.id);
                        setEditingCollectionName(col.name);
                      }}
                      aria-label={`Rename ${col.name}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteCollectionTarget(col)}
                      aria-label={`Delete ${col.name}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Recently Deleted Sermons (Recoverable Deletion) */}
      {deletedServices.length > 0 && (
        <section className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
              Recently Deleted Sermons
            </h2>
            <p className="text-xs text-[var(--selah-ink-secondary)]">
              Recoverable journal entries. Restore an entry or remove it permanently.
            </p>
          </div>
          <div className="divide-y divide-[var(--selah-border)] border-t border-[var(--selah-border)]">
            {deletedServices.map((item) => (
              <div
                key={item.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--selah-ink)] truncate">
                    {item.title.trim() || 'Untitled Service Note'}
                  </p>
                  <p className="text-xs text-[var(--selah-ink-secondary)] tabular-nums">
                    {formatServiceDate(item.serviceDate)} · {item.serviceType}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleRestoreSermon(item.id)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurgeTarget(item)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete Forever</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Storage & Backup Management */}
      <section className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[var(--selah-ink-muted)]" aria-hidden="true" />
            <div>
              <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
                Storage &amp; Backup
              </h2>
              <p className="text-xs text-[var(--selah-ink-secondary)]">
                Local SQLite storage usage and verified ZIP archive backup &amp; restore.
              </p>
            </div>
          </div>
          {storageInfo && (
            <div className="text-left sm:text-right">
              <p className="text-[11px] uppercase tracking-wider text-[var(--selah-ink-muted)]">
                Total App Storage
              </p>
              <p className="text-sm font-medium text-[var(--selah-ink)] tabular-nums">
                {formatBytes(storageInfo.totalStorageBytes)}
              </p>
            </div>
          )}
        </div>

        {storageInfo && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm pt-1">
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--selah-ink-secondary)]">Database Engine</p>
              <p className="font-medium text-[var(--selah-ink)]">
                {platformCaps.sqliteEngine}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--selah-ink-secondary)]">Database Size</p>
              <p className="font-medium text-[var(--selah-ink)] tabular-nums">
                {formatBytes(storageInfo.estimatedSizeBytes)}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--selah-ink-secondary)]">Slide Images Size</p>
              <p className="font-medium text-[var(--selah-ink)] tabular-nums">
                {formatBytes(storageInfo.slideStorageBytes)}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--selah-ink-secondary)]">Saved Sermons</p>
              <p className="font-medium text-[var(--selah-ink)] tabular-nums">
                {storageInfo.counts.services} ({storageInfo.counts.drafts} drafts)
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--selah-ink-secondary)]">Preachers</p>
              <p className="font-medium text-[var(--selah-ink)] tabular-nums">
                {storageInfo.counts.preachers}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--selah-ink-secondary)]">Bible Bookmarks</p>
              <p className="font-medium text-[var(--selah-ink)] tabular-nums">
                {storageInfo.counts.bookmarks}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--selah-ink-secondary)]">Slide Photos</p>
              <p className="font-medium text-[var(--selah-ink)] tabular-nums">
                {storageInfo.counts.slides}
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--selah-ink-secondary)]">FTS5 Full-Text</p>
              <p className="font-medium text-[var(--selah-ink)]">
                {storageInfo.fts5Supported ? 'Enabled' : 'SQL LIKE fallback'}
              </p>
            </div>
          </div>
        )}

        {/* Last Backup Details */}
        <div className="pt-4 border-t border-[var(--selah-border)] space-y-4">
          <div className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] px-4 py-3 flex items-start gap-3">
            <FileArchive
              className="w-4 h-4 text-[var(--selah-ink-muted)] mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-0.5 text-xs">
              <p className="font-medium text-[var(--selah-ink)]">
                Last Successful Backup
              </p>
              {storageInfo?.lastBackup ? (
                <p className="text-[var(--selah-ink-secondary)] tabular-nums">
                  {formatBackupTimestamp(storageInfo.lastBackup.timestamp)} ·{' '}
                  {storageInfo.lastBackup.fileName} ·{' '}
                  {formatBytes(storageInfo.lastBackup.sizeBytes)} ·{' '}
                  {storageInfo.lastBackup.serviceCount}{' '}
                  {storageInfo.lastBackup.serviceCount === 1 ? 'entry' : 'entries'} ·{' '}
                  {storageInfo.lastBackup.slideCount}{' '}
                  {storageInfo.lastBackup.slideCount === 1 ? 'slide' : 'slides'}
                </p>
              ) : (
                <p className="text-[var(--selah-ink-secondary)]">
                  No backup created yet. Create a ZIP backup to safeguard your journal and slide photos.
                </p>
              )}
            </div>
          </div>

          {backupStatus && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs leading-relaxed ${
                backupStatus.type === 'success'
                  ? 'border-[var(--selah-sage)]/40 bg-[var(--selah-sage)]/10 text-[var(--selah-ink)]'
                  : 'border-[var(--selah-danger)]/40 bg-[var(--selah-danger-soft)] text-[var(--selah-danger)]'
              }`}
            >
              {backupStatus.type === 'success' ? (
                <CheckCircle2
                  className="w-4 h-4 text-[var(--selah-sage)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <p>{backupStatus.message}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => void handleCreateBackup()}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-xs sm:text-sm font-medium transition-colors disabled:opacity-60"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {backupBusy === 'creating' ? 'Creating Backup...' : 'Create Backup (.zip)'}
              </span>
            </button>

            {lastCreatedArchive && (
              <button
                type="button"
                disabled={backupBusy !== null}
                onClick={() => void handleShareLatestBackup()}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-[var(--selah-ink)] text-xs sm:text-sm font-medium transition-colors disabled:opacity-60"
              >
                <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Share Backup</span>
              </button>
            )}

            <button
              type="button"
              disabled={backupBusy !== null}
              onClick={() => restoreInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-[var(--selah-ink)] text-xs sm:text-sm font-medium transition-colors disabled:opacity-60"
            >
              <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {backupBusy === 'inspecting'
                  ? 'Verifying Archive...'
                  : backupBusy === 'restoring'
                    ? 'Restoring...'
                    : 'Restore from Backup (.zip)'}
              </span>
            </button>

            <input
              ref={restoreInputRef}
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed"
              onChange={(e) => void handleSelectRestoreFile(e)}
              className="hidden"
              aria-label="Choose Selah backup ZIP file to restore"
            />
          </div>

          <p className="text-[11px] text-[var(--selah-ink-muted)] leading-relaxed">
            Backups bundle your complete SQLite database, all slide image binaries, and SHA-256 verification checksums in a single offline ZIP archive. Restores validate integrity before replacing local data.
          </p>
        </div>
      </section>

      {/* About Selah & Privacy */}
      <section className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[var(--selah-ink-muted)]" aria-hidden="true" />
          <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
            About Selah &amp; Privacy
          </h2>
        </div>
        <div className="space-y-2 text-sm text-[var(--selah-ink-secondary)] leading-relaxed">
          <p>
            <strong className="font-medium text-[var(--selah-ink)]">
              Selah — Pause. Reflect. Remember.
            </strong>{' '}
            is a personal sermon journal and Bible study notebook built to keep your notes calm, readable, and completely yours.
          </p>
          <p>
            Your sermon records, drafts, preachers, and Bible bookmarks remain stored locally on your device in SQLite. Selah contains no advertisements, no user tracking, no cloud uploads, and no generative AI features.
          </p>
        </div>
      </section>

      <PreacherModal
        open={preacherModalOpen}
        editingPreacher={editingPreacher}
        onClose={() => setPreacherModalOpen(false)}
        onSaved={() => void loadSettingsData()}
      />

      <ConfirmDialog
        open={deletePreacherTarget !== null}
        title="Remove preacher?"
        description={`Remove "${deletePreacherTarget?.name}" from your saved preachers? Existing sermon notes linked to this preacher will remain intact.`}
        confirmLabel="Remove Preacher"
        destructive
        onConfirm={() => void handleDeletePreacher()}
        onCancel={() => setDeletePreacherTarget(null)}
      />

      <ConfirmDialog
        open={deleteCollectionTarget !== null}
        title="Delete collection?"
        description={`Delete the "${deleteCollectionTarget?.name}" collection? Saved bookmarks inside it will remain in All Bookmarks as uncategorized.`}
        confirmLabel="Delete Collection"
        destructive
        onConfirm={() => void handleDeleteCollection()}
        onCancel={() => setDeleteCollectionTarget(null)}
      />

      <ConfirmDialog
        open={purgeTarget !== null}
        title="Permanently delete sermon?"
        description={`"${purgeTarget?.title.trim() || 'Untitled Service Note'}" and any attached slide image files will be permanently removed from local storage and cannot be recovered.`}
        confirmLabel="Delete Forever"
        destructive
        onConfirm={() => void handlePurgeSermon()}
        onCancel={() => setPurgeTarget(null)}
      />

      <ConfirmDialog
        open={pendingRestore !== null}
        title="Replace current journal with backup?"
        description={
          pendingRestore
            ? `Archive "${pendingRestore.fileName}" passed SHA-256 and SQLite integrity verification (created ${formatBackupTimestamp(
                pendingRestore.inspection.manifest.createdAt,
              )}). It contains ${pendingRestore.inspection.manifest.counts.services} sermons, ${pendingRestore.inspection.manifest.counts.drafts} drafts, ${pendingRestore.inspection.manifest.counts.lessons} lessons, ${pendingRestore.inspection.manifest.counts.slides} slide photos, and ${pendingRestore.inspection.manifest.counts.bookmarks} bookmarks. Restoring will replace all existing local sermons, reflections, settings, and slide photographs.`
            : ''
        }
        confirmLabel={backupBusy === 'restoring' ? 'Restoring...' : 'Restore & Replace Data'}
        destructive
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => {
          if (backupBusy !== 'restoring') setPendingRestore(null);
        }}
      />
    </div>
  );
}
