import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  ADDITIONAL_NOTE_CATEGORIES,
  type AdditionalNote,
  type AdditionalNoteCategory,
} from '../../types/domain';

interface AdditionalTeachingsSectionProps {
  notes: AdditionalNote[];
  onAddNote: (input: {
    category: AdditionalNoteCategory;
    customCategory: string | null;
    title: string;
    content: string;
  }) => Promise<void>;
  onChangeNote: (
    noteId: string,
    patch: Partial<{
      category: AdditionalNoteCategory;
      customCategory: string | null;
      title: string;
      content: string;
    }>,
  ) => void;
  onBlurNote: () => void;
  onDeleteNote: (noteId: string) => Promise<void>;
}

export function AdditionalTeachingsSection({
  notes,
  onAddNote,
  onChangeNote,
  onBlurNote,
  onDeleteNote,
}: AdditionalTeachingsSectionProps) {
  const [category, setCategory] = useState<AdditionalNoteCategory>('Definition');
  const [customCategory, setCustomCategory] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [adding, setAdding] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdditionalNote | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !content.trim()) return;
    setAdding(true);
    try {
      await onAddNote({
        category,
        customCategory: category === 'Custom' ? customCategory.trim() || null : null,
        title: title.trim() || 'Untitled Note',
        content,
      });
      setTitle('');
      setContent('');
      setCustomCategory('');
    } finally {
      setAdding(false);
    }
  };

  return (
    <section
      aria-labelledby="additional-teachings-heading"
      className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="space-y-1">
          <h2
            id="additional-teachings-heading"
            className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
          >
            Additional Teachings
          </h2>
          <p className="text-xs text-[var(--selah-ink-secondary)]">
            Definitions, illustrations, quotes, or historical background outside individual lessons.
          </p>
        </div>
        <span className="text-xs text-[var(--selah-ink-secondary)] tabular-nums">
          {notes.length} {notes.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {notes.length > 0 && (
        <div className="space-y-4">
          {notes.map((note) => (
            <article
              key={note.id}
              className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 flex-1">
                  <select
                    aria-label="Teaching category"
                    value={note.category}
                    onChange={(e) =>
                      onChangeNote(note.id, {
                        category: e.target.value as AdditionalNoteCategory,
                      })
                    }
                    onBlur={onBlurNote}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-xs font-medium text-[var(--selah-ink)]"
                  >
                    {ADDITIONAL_NOTE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat === 'Custom' ? 'Custom category' : cat}
                      </option>
                    ))}
                  </select>

                  {note.category === 'Custom' && (
                    <input
                      type="text"
                      value={note.customCategory ?? ''}
                      onChange={(e) =>
                        onChangeNote(note.id, { customCategory: e.target.value })
                      }
                      onBlur={onBlurNote}
                      placeholder="Custom category name"
                      aria-label="Custom category name"
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-xs text-[var(--selah-ink)]"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (note.title.trim() || note.content.trim()) {
                      setDeleteTarget(note);
                    } else {
                      void onDeleteNote(note.id);
                    }
                  }}
                  aria-label={`Delete teaching ${note.title || 'entry'}`}
                  className="min-h-[40px] min-w-[40px] self-end sm:self-center flex items-center justify-center rounded-xl text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)] transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <input
                type="text"
                value={note.title}
                onChange={(e) => onChangeNote(note.id, { title: e.target.value })}
                onBlur={onBlurNote}
                placeholder="Teaching title"
                aria-label="Teaching title"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] font-serif-journal text-base text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
              />

              <textarea
                rows={4}
                value={note.content}
                onChange={(e) => onChangeNote(note.id, { content: e.target.value })}
                onBlur={onBlurNote}
                placeholder="Write the definition, quote, historical context, or note..."
                aria-label="Teaching content"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-sm leading-relaxed text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
              />
            </article>
          ))}
        </div>
      )}

      {/* Add New Additional Teaching */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-dashed border-[var(--selah-border)] p-4 sm:p-5 space-y-3"
      >
        <p className="text-sm font-medium text-[var(--selah-ink)]">
          Add Teaching Entry
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="new-teaching-category"
              className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
            >
              Category
            </label>
            <select
              id="new-teaching-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as AdditionalNoteCategory)
              }
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)]"
            >
              {ADDITIONAL_NOTE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'Custom' ? 'Custom category' : cat}
                </option>
              ))}
            </select>
          </div>

          {category === 'Custom' && (
            <div className="space-y-1">
              <label
                htmlFor="new-teaching-custom-cat"
                className="block text-xs font-medium text-[var(--selah-ink-secondary)]"
              >
                Custom Category Label
              </label>
              <input
                id="new-teaching-custom-cat"
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="e.g., Greek Word Study"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)]"
              />
            </div>
          )}
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (e.g., Meaning of 'Abide' in John 15)"
          aria-label="New teaching title"
          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
        />

        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write the teaching note..."
          aria-label="New teaching content"
          className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm leading-relaxed text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
        />

        <button
          type="submit"
          disabled={adding || (!title.trim() && !content.trim())}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] disabled:opacity-50 text-[var(--selah-sage-ink)] text-sm font-medium transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{adding ? 'Adding...' : 'Add Teaching'}</span>
        </button>
      </form>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete teaching entry?"
        description={`Remove "${deleteTarget?.title.trim() || 'this teaching note'}" from this sermon?`}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setDeleteTarget(null);
          await onDeleteNote(id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
