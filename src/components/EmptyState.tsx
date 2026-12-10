import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] px-6 py-10 text-center space-y-3">
      <div className="w-11 h-11 rounded-full bg-[var(--selah-subtle)] text-[var(--selah-ink-muted)] mx-auto flex items-center justify-center">
        {icon}
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="font-serif-journal text-lg font-medium text-[var(--selah-ink)]">
          {title}
        </h3>
        <p className="text-sm text-[var(--selah-ink-secondary)] leading-relaxed">
          {description}
        </p>
      </div>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
