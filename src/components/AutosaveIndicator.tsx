import { AlertCircle, Check, Clock, Loader2 } from 'lucide-react';
import type { AutosaveState } from '../types/domain';
import { formatShortTime } from '../utils/date';

interface AutosaveIndicatorProps {
  status: AutosaveState;
  lastSavedAt: string | null;
  errorMessage?: string | null;
}

export function AutosaveIndicator({
  status,
  lastSavedAt,
  errorMessage,
}: AutosaveIndicatorProps) {
  if (status === 'idle' && !lastSavedAt) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--selah-ink-secondary)] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Autosave ready</span>
      </span>
    );
  }

  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--selah-ink-secondary)] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Unsaved edits</span>
      </span>
    );
  }

  if (status === 'saving') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-[var(--selah-ink-muted)] whitespace-nowrap">
        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
        <span>Saving...</span>
      </span>
    );
  }

  if (status === 'error') {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs text-[var(--selah-danger)] whitespace-nowrap"
        title={errorMessage ?? 'Save error'}
      >
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Save failed</span>
      </span>
    );
  }

  const timeLabel = lastSavedAt ? formatShortTime(lastSavedAt) : '';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--selah-sage)] dark:text-[#8FB099] whitespace-nowrap">
      <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{timeLabel ? `Saved ${timeLabel}` : 'Saved'}</span>
    </span>
  );
}
