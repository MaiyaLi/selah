import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DuplicatePreacherError,
  preacherRepository,
} from '../repositories/preacherRepository';
import type { Preacher } from '../types/domain';
import { PreacherInputSchema } from '../schema/validation';

interface PreacherModalProps {
  open: boolean;
  editingPreacher?: Preacher | null;
  initialName?: string;
  onClose: () => void;
  onSaved: (preacher: Preacher) => void;
  onSelectExisting?: (preacher: Preacher) => void;
}

export function PreacherModal({
  open,
  editingPreacher = null,
  initialName = '',
  onClose,
  onSaved,
  onSelectExisting,
}: PreacherModalProps) {
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [churchOrMinistry, setChurchOrMinistry] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [duplicatePreacher, setDuplicatePreacher] = useState<Preacher | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingPreacher) {
      setName(editingPreacher.name);
      setRoleTitle(editingPreacher.roleTitle ?? '');
      setChurchOrMinistry(editingPreacher.churchOrMinistry ?? '');
      setNotes(editingPreacher.notes ?? '');
    } else {
      setName(initialName);
      setRoleTitle('');
      setChurchOrMinistry('');
      setNotes('');
    }
    setError(null);
    setDuplicatePreacher(null);
  }, [open, editingPreacher, initialName]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDuplicatePreacher(null);

    const parsed = PreacherInputSchema.safeParse({
      name,
      roleTitle: roleTitle || null,
      churchOrMinistry: churchOrMinistry || null,
      notes: notes || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check preacher details.');
      return;
    }

    setSaving(true);
    try {
      const saved = editingPreacher
        ? await preacherRepository.update(editingPreacher.id, parsed.data)
        : await preacherRepository.create(parsed.data);
      onSaved(saved);
      onClose();
    } catch (err) {
      if (err instanceof DuplicatePreacherError) {
        setDuplicatePreacher(err.existingPreacher);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to save preacher.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preacher-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-6 shadow-xl max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--selah-border)]">
          <h2
            id="preacher-modal-title"
            className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
          >
            {editingPreacher ? 'Edit Preacher' : 'Add Preacher'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preacher dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:bg-[var(--selah-subtle)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-5">
          {error && (
            <div className="rounded-xl border border-[var(--selah-danger)]/30 bg-[var(--selah-danger-soft)] p-3.5 text-sm text-[var(--selah-danger)] space-y-2">
              <p>{error}</p>
              {duplicatePreacher && onSelectExisting && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectExisting(duplicatePreacher);
                    onClose();
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[var(--selah-surface)] border border-[var(--selah-border)] text-xs font-medium text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)] transition-colors"
                >
                  Use existing "{duplicatePreacher.name}"
                </button>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="preacher-name"
              className="block text-sm font-medium text-[var(--selah-ink)]"
            >
              Full Name <span className="text-[var(--selah-danger)]">*</span>
            </label>
            <input
              id="preacher-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Pastor Samuel Reyes"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="preacher-role"
                className="block text-sm font-medium text-[var(--selah-ink)]"
              >
                Role or Title
              </label>
              <input
                id="preacher-role"
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g., Senior Pastor"
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="preacher-church"
                className="block text-sm font-medium text-[var(--selah-ink)]"
              >
                Church or Ministry
              </label>
              <input
                id="preacher-church"
                type="text"
                value={churchOrMinistry}
                onChange={(e) => setChurchOrMinistry(e.target.value)}
                placeholder="e.g., Grace Fellowship"
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="preacher-notes"
              className="block text-sm font-medium text-[var(--selah-ink)]"
            >
              Notes
            </label>
            <textarea
              id="preacher-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional personal notes about this speaker or series"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] disabled:opacity-60 text-[var(--selah-sage-ink)] text-sm font-medium transition-colors"
            >
              {saving ? 'Saving...' : editingPreacher ? 'Save Changes' : 'Save Preacher'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
