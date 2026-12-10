import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Edit3, FileDown, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PdfExportModal } from '../components/export/PdfExportModal';
import { SlideImage } from '../components/slides/SlideImage';
import { SlideViewerModal } from '../components/slides/SlideViewerModal';
import { sermonNotesRepository } from '../repositories/sermonNotesRepository';
import { sermonScriptureRepository } from '../repositories/sermonScriptureRepository';
import { serviceRepository } from '../repositories/serviceRepository';
import { slideRepository } from '../repositories/slideRepository';
import type {
  AdditionalNote,
  ServiceLesson,
  ServiceRecord,
  ServiceReflection,
  ServiceScripture,
  SlideRecord,
} from '../types/domain';
import { formatServiceDate, formatShortTime } from '../utils/date';

export function ServiceReaderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [service, setService] = useState<ServiceRecord | null>(null);
  const [mainScripture, setMainScripture] = useState<ServiceScripture | null>(null);
  const [additionalScriptures, setAdditionalScriptures] = useState<ServiceScripture[]>([]);
  const [lessons, setLessons] = useState<ServiceLesson[]>([]);
  const [additionalNotes, setAdditionalNotes] = useState<AdditionalNote[]>([]);
  const [reflection, setReflection] = useState<ServiceReflection | null>(null);
  const [slides, setSlides] = useState<SlideRecord[]>([]);
  const [viewerModal, setViewerModal] = useState<{
    open: boolean;
    initialSlideId: string | null;
    scopedSlides: SlideRecord[];
  }>({ open: false, initialSlideId: null, scopedSlides: [] });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [pdfExportOpen, setPdfExportOpen] = useState(false);

  const loadService = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [record, scripturesRes, lessonsRes, notesRes, reflectionRes, slidesRes] =
        await Promise.all([
          serviceRepository.getById(id),
          sermonScriptureRepository.listByService(id),
          sermonScriptureRepository.listLessonsByService(id),
          sermonNotesRepository.listAdditionalNotes(id),
          sermonNotesRepository.getReflection(id),
          slideRepository.listByService(id),
        ]);
      if (!record) {
        setError('This sermon record could not be found.');
      } else {
        setService(record);
        setMainScripture(scripturesRes.mainScripture);
        setAdditionalScriptures(scripturesRes.additionalScriptures);
        setLessons(lessonsRes);
        setAdditionalNotes(notesRes);
        setReflection(reflectionRes);
        setSlides(slidesRes);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sermon.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadService();
  }, [loadService]);

  const handleDelete = async () => {
    if (!service) return;
    setConfirmDeleteOpen(false);
    await serviceRepository.softDelete(service.id);
    navigate('/sermons');
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="h-10 w-36 rounded-xl bg-[var(--selah-surface)] border border-[var(--selah-border)] animate-pulse" />
        <div className="h-80 rounded-2xl bg-[var(--selah-surface)] border border-[var(--selah-border)] animate-pulse" />
      </div>
    );
  }

  if (error || !service) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-6 space-y-4">
        <h1 className="font-serif-journal text-2xl font-medium">Entry Unavailable</h1>
        <p className="text-sm text-[var(--selah-ink-secondary)]">
          {error ?? 'Sermon record not found.'}
        </p>
        <Link
          to="/sermons"
          className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl bg-[var(--selah-sage)] text-[var(--selah-sage-ink)] text-sm font-medium"
        >
          Back to Sermons
        </Link>
      </div>
    );
  }

  const reflectionItems = reflection
    ? [
        { label: 'What did I learn?', value: reflection.whatLearned },
        { label: 'What stood out to me?', value: reflection.whatStoodOut },
        { label: 'How can I apply this lesson?', value: reflection.howToApply },
        { label: 'What questions do I still have?', value: reflection.questions },
        { label: 'Personal prayer notes', value: reflection.prayerNotes },
      ].filter((item) => item.value.trim().length > 0)
    : [];

  const serviceLevelSlides = slides.filter((s) => s.lessonId === null);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link
          to="/sermons"
          className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Sermons</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPdfExportOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-sm font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" aria-hidden="true" />
            <span>Export PDF</span>
          </button>
          <Link
            to={`/sermons/${service.id}/edit`}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
            <span>Edit Notes</span>
          </Link>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            aria-label="Delete sermon"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)] transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <article className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-6 sm:p-8 space-y-8">
        {/* 1. Service Information */}
        <header className="space-y-3 pb-6 border-b border-[var(--selah-border)]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--selah-ink-secondary)]">
            {service.isDraft && (
              <>
                <span className="font-medium text-[var(--selah-warning)]">Draft</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="tabular-nums">{formatServiceDate(service.serviceDate)}</span>
            <span aria-hidden="true">·</span>
            <span>{service.serviceType}</span>
            {service.preacherName && (
              <>
                <span aria-hidden="true">·</span>
                <span>{service.preacherName}</span>
              </>
            )}
            {service.location && (
              <>
                <span aria-hidden="true">·</span>
                <span>{service.location}</span>
              </>
            )}
          </div>

          <h1 className="font-serif-journal text-3xl sm:text-4xl font-medium tracking-tight text-[var(--selah-ink)] text-balance">
            {service.title.trim() || 'Untitled Service Note'}
          </h1>

          <p className="text-xs text-[var(--selah-ink-secondary)]">
            Last updated {formatShortTime(service.updatedAt)}
          </p>

          {service.summaryNotes.trim() && (
            <div className="pt-3 text-base leading-[1.75] text-[var(--selah-ink)] whitespace-pre-wrap max-w-[68ch]">
              {service.summaryNotes}
            </div>
          )}
        </header>

        {/* 2. Main Bible Passage */}
        {mainScripture && (
          <section className="space-y-2 pb-6 border-b border-[var(--selah-border)]">
            <h2 className="text-xs font-medium text-[var(--selah-ink-secondary)]">
              Main Bible Passage
            </h2>
            <p className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
              {mainScripture.referenceText}{' '}
              <span className="font-sans text-xs font-normal text-[var(--selah-ink-secondary)]">
                ({mainScripture.translationCode})
              </span>
            </p>
            {mainScripture.verseText && (
              <p className="font-serif-journal text-base leading-[1.8] text-[var(--selah-ink)] max-w-[68ch]">
                {mainScripture.verseText}
              </p>
            )}
            {mainScripture.annotation && (
              <p className="text-sm text-[var(--selah-ink-secondary)]">
                Note: {mainScripture.annotation}
              </p>
            )}
          </section>
        )}

        {/* 3. Additional Bible References */}
        {additionalScriptures.length > 0 && (
          <section className="space-y-4 pb-6 border-b border-[var(--selah-border)]">
            <h2 className="text-xs font-medium text-[var(--selah-ink-secondary)]">
              Additional Bible References
            </h2>
            <div className="space-y-4">
              {additionalScriptures.map((sc) => (
                <div key={sc.id} className="space-y-1">
                  <p className="font-serif-journal text-base font-medium text-[var(--selah-ink)]">
                    {sc.referenceText}{' '}
                    <span className="font-sans text-xs font-normal text-[var(--selah-ink-secondary)]">
                      ({sc.translationCode})
                    </span>
                  </p>
                  {sc.verseText && (
                    <p className="font-serif-journal text-sm leading-relaxed text-[var(--selah-ink)] max-w-[68ch]">
                      {sc.verseText}
                    </p>
                  )}
                  {sc.annotation && (
                    <p className="text-xs text-[var(--selah-ink-secondary)]">
                      Note: {sc.annotation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. Individual Lessons */}
        {lessons.length > 0 && (
          <section className="space-y-6 pb-6 border-b border-[var(--selah-border)]">
            <h2 className="text-xs font-medium text-[var(--selah-ink-secondary)]">
              Sermon Lessons
            </h2>
            <div className="space-y-7">
              {lessons.map((lesson, idx) => (
                <div key={lesson.id} className="space-y-2.5">
                  <h3 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
                    {idx + 1}. {lesson.title.trim() || `Lesson ${idx + 1}`}
                  </h3>

                  {lesson.explanation.trim() && (
                    <p className="text-base leading-[1.75] text-[var(--selah-ink)] whitespace-pre-wrap max-w-[68ch]">
                      {lesson.explanation}
                    </p>
                  )}

                  {lesson.scriptures.length > 0 && (
                    <div className="pt-1 space-y-2.5">
                      {lesson.scriptures.map((sc) => (
                        <div
                          key={sc.id}
                          className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-3.5 space-y-1"
                        >
                          <p className="font-serif-journal text-sm font-medium text-[var(--selah-ink)]">
                            {sc.referenceText} ({sc.translationCode})
                          </p>
                          {sc.verseText && (
                            <p className="font-serif-journal text-sm leading-relaxed text-[var(--selah-ink-secondary)]">
                              {sc.verseText}
                            </p>
                          )}
                          {sc.annotation && (
                            <p className="text-xs text-[var(--selah-ink-secondary)]">
                              Note: {sc.annotation}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {lesson.notes && lesson.notes.trim() && (
                    <p className="text-sm text-[var(--selah-ink-secondary)] leading-relaxed whitespace-pre-wrap max-w-[68ch]">
                      Additional notes: {lesson.notes}
                    </p>
                  )}

                  {(() => {
                    const lessonSlides = slides.filter((s) => s.lessonId === lesson.id);
                    if (lessonSlides.length === 0) return null;
                    return (
                      <div className="pt-2 space-y-2.5">
                        <p className="text-xs font-medium text-[var(--selah-ink-secondary)]">
                          Lesson Slides ({lessonSlides.length})
                        </p>
                        <div className="space-y-3">
                          {lessonSlides.map((slide, sIdx) => (
                            <div
                              key={slide.id}
                              className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-3.5 flex flex-col sm:flex-row gap-3.5"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setViewerModal({
                                    open: true,
                                    initialSlideId: slide.id,
                                    scopedSlides: lessonSlides,
                                  })
                                }
                                className="w-full sm:w-36 h-24 rounded-lg overflow-hidden border border-[var(--selah-border)] bg-black/5 shrink-0"
                              >
                                <SlideImage
                                  filePath={slide.filePath}
                                  alt={slide.caption || `Lesson slide ${sIdx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                              <div className="min-w-0 space-y-1">
                                <p className="text-xs font-medium text-[var(--selah-ink)]">
                                  {slide.caption?.trim() || `Slide ${sIdx + 1}`}
                                </p>
                                {slide.ocrText && slide.ocrText.trim() && (
                                  <p className="text-xs leading-relaxed text-[var(--selah-ink-secondary)] whitespace-pre-wrap">
                                    {slide.ocrText}
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. Additional Teachings */}
        {additionalNotes.length > 0 && (
          <section className="space-y-5 pb-6 border-b border-[var(--selah-border)]">
            <h2 className="text-xs font-medium text-[var(--selah-ink-secondary)]">
              Additional Teachings
            </h2>
            <div className="space-y-5">
              {additionalNotes.map((note) => {
                const categoryLabel =
                  note.category === 'Custom' && note.customCategory
                    ? note.customCategory
                    : note.category;
                return (
                  <div key={note.id} className="space-y-1">
                    <p className="text-xs font-medium text-[var(--selah-ink-muted)]">
                      {categoryLabel}
                    </p>
                    <h3 className="font-serif-journal text-lg font-medium text-[var(--selah-ink)]">
                      {note.title.trim() || 'Untitled Note'}
                    </h3>
                    {note.content.trim() && (
                      <p className="text-sm sm:text-base leading-[1.7] text-[var(--selah-ink)] whitespace-pre-wrap max-w-[68ch]">
                        {note.content}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 6. Presentation Slides (Distinct from Written Sermon Notes) */}
        {serviceLevelSlides.length > 0 && (
          <section className="space-y-4 pb-6 border-b border-[var(--selah-border)]">
            <div className="space-y-0.5">
              <h2 className="text-xs font-medium text-[var(--selah-ink-secondary)]">
                Presentation Slides ({serviceLevelSlides.length})
              </h2>
              <p className="text-xs text-[var(--selah-ink-secondary)]">
                Photographed sermon slides and extracted text
              </p>
            </div>

            <div className="space-y-4">
              {serviceLevelSlides.map((slide, idx) => (
                <div
                  key={slide.id}
                  className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-4 flex flex-col sm:flex-row gap-4"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setViewerModal({
                        open: true,
                        initialSlideId: slide.id,
                        scopedSlides: serviceLevelSlides,
                      })
                    }
                    className="w-full sm:w-44 h-32 rounded-xl overflow-hidden border border-[var(--selah-border)] bg-black/5 shrink-0"
                  >
                    <SlideImage
                      filePath={slide.filePath}
                      alt={slide.caption || `Presentation slide ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <p className="text-xs font-medium text-[var(--selah-ink-muted)] tabular-nums">
                      Slide {idx + 1} of {serviceLevelSlides.length}
                      {slide.isOcrEdited ? ' · Manually edited text' : ''}
                    </p>
                    {slide.caption?.trim() && (
                      <h3 className="font-serif-journal text-base font-medium text-[var(--selah-ink)]">
                        {slide.caption}
                      </h3>
                    )}
                    {slide.ocrText && slide.ocrText.trim() ? (
                      <p className="text-sm leading-relaxed text-[var(--selah-ink)] whitespace-pre-wrap max-w-[68ch]">
                        {slide.ocrText}
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--selah-ink-secondary)]">
                        Tap the slide photograph to view full size.
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 7. Personal Reflections (Distinct from Preacher's Teachings) */}
        {reflectionItems.length > 0 && (
          <section className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-5 sm:p-6 space-y-5">
            <div className="space-y-0.5">
              <h2 className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]">
                Personal Reflections
              </h2>
              <p className="text-xs text-[var(--selah-ink-secondary)]">
                Personal study response and prayer notes
              </p>
            </div>

            <div className="space-y-4">
              {reflectionItems.map((item) => (
                <div key={item.label} className="space-y-1">
                  <h3 className="text-xs font-semibold text-[var(--selah-ink-muted)]">
                    {item.label}
                  </h3>
                  <p className="text-sm sm:text-base leading-[1.7] text-[var(--selah-ink)] whitespace-pre-wrap max-w-[68ch]">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {!service.summaryNotes.trim() &&
          !mainScripture &&
          additionalScriptures.length === 0 &&
          lessons.length === 0 &&
          additionalNotes.length === 0 &&
          slides.length === 0 &&
          reflectionItems.length === 0 && (
            <p className="text-sm text-[var(--selah-ink-secondary)] italic">
              No sermon notes, lessons, slides, or reflections recorded in this entry yet. Tap Edit Notes to continue writing.
            </p>
          )}
      </article>

      <SlideViewerModal
        open={viewerModal.open}
        slides={viewerModal.scopedSlides}
        initialSlideId={viewerModal.initialSlideId}
        readOnly
        onClose={() =>
          setViewerModal({ open: false, initialSlideId: null, scopedSlides: [] })
        }
      />

      <PdfExportModal
        open={pdfExportOpen}
        serviceId={service.id}
        sermonTitle={service.title.trim() || 'Untitled Service Note'}
        onClose={() => setPdfExportOpen(false)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete sermon note?"
        description="This entry will be moved to Recently Deleted in Settings, where you can restore it anytime."
        confirmLabel="Move to Trash"
        destructive
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
