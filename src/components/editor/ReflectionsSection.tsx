export interface ReflectionFormState {
  whatLearned: string;
  whatStoodOut: string;
  howToApply: string;
  questions: string;
  prayerNotes: string;
}

interface ReflectionsSectionProps {
  value: ReflectionFormState;
  onChange: (next: ReflectionFormState) => void;
  onBlur: () => void;
}

const REFLECTION_PROMPTS: {
  key: keyof ReflectionFormState;
  label: string;
  placeholder: string;
  rows: number;
}[] = [
  {
    key: 'whatLearned',
    label: 'What did I learn?',
    placeholder: 'Key truths or reminders that became clearer to you...',
    rows: 4,
  },
  {
    key: 'whatStoodOut',
    label: 'What stood out to me?',
    placeholder: 'A verse, phrase, or conviction that lingered in your heart...',
    rows: 4,
  },
  {
    key: 'howToApply',
    label: 'How can I apply this lesson?',
    placeholder: 'Concrete steps for this week in your walk, family, or work...',
    rows: 4,
  },
  {
    key: 'questions',
    label: 'What questions do I still have?',
    placeholder: 'Passages to study further or questions to revisit...',
    rows: 3,
  },
  {
    key: 'prayerNotes',
    label: 'Personal prayer notes',
    placeholder: 'A quiet prayer of gratitude, confession, or petition...',
    rows: 4,
  },
];

export function ReflectionsSection({
  value,
  onChange,
  onBlur,
}: ReflectionsSectionProps) {
  return (
    <section
      aria-labelledby="personal-reflections-heading"
      className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-6"
    >
      <div className="space-y-1 pb-3 border-b border-[var(--selah-border)]">
        <h2
          id="personal-reflections-heading"
          className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
        >
          Personal Reflections
        </h2>
        <p className="text-xs text-[var(--selah-ink-secondary)]">
          Your personal journal response, kept separate from the preacher’s teachings. Leave any prompt empty whenever you wish.
        </p>
      </div>

      <div className="space-y-5">
        {REFLECTION_PROMPTS.map((prompt) => (
          <div key={prompt.key} className="space-y-1.5">
            <label
              htmlFor={`reflection-${prompt.key}`}
              className="block font-serif-journal text-base font-medium text-[var(--selah-ink)]"
            >
              {prompt.label}
            </label>
            <textarea
              id={`reflection-${prompt.key}`}
              rows={prompt.rows}
              value={value[prompt.key]}
              onChange={(e) =>
                onChange({
                  ...value,
                  [prompt.key]: e.target.value,
                })
              }
              onBlur={onBlur}
              placeholder={prompt.placeholder}
              className="w-full px-4 py-3 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm sm:text-base leading-relaxed text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y"
            />
          </div>
        ))}
      </div>
    </section>
  );
}
