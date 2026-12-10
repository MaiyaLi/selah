import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Edit2,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useDatabaseContext } from '../app/DatabaseProvider';
import { AutosaveIndicator } from '../components/AutosaveIndicator';
import { AdditionalTeachingsSection } from '../components/editor/AdditionalTeachingsSection';
import { LessonsSection } from '../components/editor/LessonsSection';
import {
  ReflectionsSection,
  type ReflectionFormState,
} from '../components/editor/ReflectionsSection';
import { SlidesSection } from '../components/editor/SlidesSection';
import { PreacherModal } from '../components/PreacherModal';
import { ScripturePickerModal } from '../components/ScripturePickerModal';
import { SlideStagingModal } from '../components/slides/SlideStagingModal';
import { SlideViewerModal } from '../components/slides/SlideViewerModal';
import { useAutosave } from '../hooks/useAutosave';
import { preacherRepository } from '../repositories/preacherRepository';
import { sermonNotesRepository } from '../repositories/sermonNotesRepository';
import { sermonScriptureRepository } from '../repositories/sermonScriptureRepository';
import { serviceRepository } from '../repositories/serviceRepository';
import { slideRepository } from '../repositories/slideRepository';
import type { ScriptureInput } from '../schema/validation';
import { ocrService } from '../services/ocr/ocrService';
import {
  SERVICE_TYPES,
  type AdditionalNote,
  type AdditionalNoteCategory,
  type AutosaveState,
  type Preacher,
  type PreacherWithCount,
  type ServiceLesson,
  type ServiceScripture,
  type ServiceType,
  type SlideRecord,
} from '../types/domain';
import { getTodayIsoDate } from '../utils/date';

interface EditorFormState {
  title: string;
  serviceDate: string;
  serviceType: ServiceType;
  preacherId: string;
  location: string;
  summaryNotes: string;
  isDraft: boolean;
}

function createEmptyFormState(): EditorFormState {
  return {
    title: '',
    serviceDate: getTodayIsoDate(),
    serviceType: 'Sunday Worship',
    preacherId: '',
    location: '',
    summaryNotes: '',
    isDraft: true,
  };
}

function createEmptyReflectionState(): ReflectionFormState {
  return {
    whatLearned: '',
    whatStoodOut: '',
    howToApply: '',
    questions: '',
    prayerNotes: '',
  };
}

type EditorSectionKey =
  | 'info'
  | 'scriptures'
  | 'lessons'
  | 'slides'
  | 'teachings'
  | 'reflections';

const EDITOR_SECTIONS: { key: EditorSectionKey; label: string }[] = [
  { key: 'info', label: 'Service & Notes' },
  { key: 'scriptures', label: 'Scriptures' },
  { key: 'lessons', label: 'Lessons' },
  { key: 'slides', label: 'Slides' },
  { key: 'teachings', label: 'Teachings' },
  { key: 'reflections', label: 'Reflections' },
];

type ScriptureModalMode =
  | { kind: 'main'; existing: ServiceScripture | null }
  | { kind: 'additional'; existing: ServiceScripture | null }
  | { kind: 'lesson'; lessonId: string; existing: ServiceScripture | null };

export function ServiceEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { preferences } = useDatabaseContext();

  const [activeSection, setActiveSection] = useState<EditorSectionKey>('info');
  const [form, setForm] = useState<EditorFormState>(createEmptyFormState);
  const [reflectionForm, setReflectionForm] = useState<ReflectionFormState>(
    createEmptyReflectionState,
  );
  const [preachers, setPreachers] = useState<PreacherWithCount[]>([]);
  const [mainScripture, setMainScripture] = useState<ServiceScripture | null>(null);
  const [additionalScriptures, setAdditionalScriptures] = useState<ServiceScripture[]>([]);
  const [lessons, setLessons] = useState<ServiceLesson[]>([]);
  const [additionalNotes, setAdditionalNotes] = useState<AdditionalNote[]>([]);
  const [slides, setSlides] = useState<SlideRecord[]>([]);

  const [loading, setLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingExplicit, setSavingExplicit] = useState(false);

  const [preacherModalOpen, setPreacherModalOpen] = useState(false);
  const [editingPreacher, setEditingPreacher] = useState<Preacher | null>(null);
  const [scriptureModal, setScriptureModal] = useState<ScriptureModalMode | null>(null);
  const [slideStagingTarget, setSlideStagingTarget] = useState<{
    open: boolean;
    lessonId: string | null;
  }>({ open: false, lessonId: null });
  const [slideViewerState, setSlideViewerState] = useState<{
    open: boolean;
    initialSlideId: string | null;
    scopeLessonId: string | null | 'all';
  }>({ open: false, initialSlideId: null, scopeLessonId: 'all' });

  // Child-list (lessons & teachings) debounced autosave state
  const [childAutosaveStatus, setChildAutosaveStatus] = useState<AutosaveState>('idle');
  const [childLastSavedAt, setChildLastSavedAt] = useState<string | null>(null);
  const [childAutosaveError, setChildAutosaveError] = useState<string | null>(null);

  const lessonsRef = useRef<ServiceLesson[]>([]);
  const additionalNotesRef = useRef<AdditionalNote[]>([]);
  const dirtyLessonIdsRef = useRef<Set<string>>(new Set());
  const dirtyTeachingIdsRef = useRef<Set<string>>(new Set());
  const childTimerRef = useRef<number | null>(null);
  const childFlushLockRef = useRef<Promise<void> | null>(null);

  lessonsRef.current = lessons;
  additionalNotesRef.current = additionalNotes;

  // Protects against duplicate record creation during concurrent/rapid autosaves.
  // Starts null so mounting /sermons/:id/edit always loads the persisted record.
  const activeRecordIdRef = useRef<string | null>(null);
  const createLockRef = useRef<Promise<string> | null>(null);
  const latestFormRef = useRef<EditorFormState>(form);
  latestFormRef.current = form;

  const loadPreachers = useCallback(async () => {
    const list = await preacherRepository.list();
    setPreachers(list);
  }, []);

  const loadServiceExtras = useCallback(async (serviceId: string) => {
    const [scripturesRes, lessonsRes, notesRes, reflectionRes, slidesRes] =
      await Promise.all([
        sermonScriptureRepository.listByService(serviceId),
        sermonScriptureRepository.listLessonsByService(serviceId),
        sermonNotesRepository.listAdditionalNotes(serviceId),
        sermonNotesRepository.getReflection(serviceId),
        slideRepository.listByService(serviceId),
      ]);
    setMainScripture(scripturesRes.mainScripture);
    setAdditionalScriptures(scripturesRes.additionalScriptures);
    setLessons(lessonsRes);
    setAdditionalNotes(notesRes);
    setSlides(slidesRes);

    const loadedReflection: ReflectionFormState = reflectionRes
      ? {
          whatLearned: reflectionRes.whatLearned,
          whatStoodOut: reflectionRes.whatStoodOut,
          howToApply: reflectionRes.howToApply,
          questions: reflectionRes.questions,
          prayerNotes: reflectionRes.prayerNotes,
        }
      : createEmptyReflectionState();
    return loadedReflection;
  }, []);

  useEffect(() => {
    void loadPreachers();
  }, [loadPreachers]);

  const ensureServiceRecord = useCallback(
    async (snapshot?: EditorFormState): Promise<string> => {
      const existingId = activeRecordIdRef.current;
      if (existingId) return existingId;

      if (createLockRef.current) {
        return createLockRef.current;
      }

      const source = snapshot ?? latestFormRef.current;
      const payload = {
        title: source.title,
        serviceDate: source.serviceDate || getTodayIsoDate(),
        serviceType: source.serviceType,
        preacherId: source.preacherId ? source.preacherId : null,
        location: source.location.trim() || null,
        summaryNotes: source.summaryNotes,
        isDraft: source.isDraft,
      };

      const createPromise = (async () => {
        const created = await serviceRepository.create(payload);
        activeRecordIdRef.current = created.id;
        navigate(`/sermons/${created.id}/edit`, { replace: true });
        return created.id;
      })();

      createLockRef.current = createPromise;
      try {
        return await createPromise;
      } finally {
        createLockRef.current = null;
      }
    },
    [navigate],
  );

  const persistForm = useCallback(
    async (snapshot: EditorFormState) => {
      const payload = {
        title: snapshot.title,
        serviceDate: snapshot.serviceDate || getTodayIsoDate(),
        serviceType: snapshot.serviceType,
        preacherId: snapshot.preacherId ? snapshot.preacherId : null,
        location: snapshot.location.trim() || null,
        summaryNotes: snapshot.summaryNotes,
        isDraft: snapshot.isDraft,
      };

      const existingId = activeRecordIdRef.current;
      if (existingId) {
        await serviceRepository.update(existingId, payload);
        return;
      }

      if (createLockRef.current) {
        const createdId = await createLockRef.current;
        await serviceRepository.update(createdId, payload);
        return;
      }

      await ensureServiceRecord(snapshot);
    },
    [ensureServiceRecord],
  );

  const hasContentToCreate = useCallback((val: EditorFormState) => {
    if (activeRecordIdRef.current) return true;
    return (
      val.title.trim().length > 0 ||
      val.summaryNotes.trim().length > 0 ||
      val.preacherId.length > 0 ||
      val.location.trim().length > 0
    );
  }, []);

  const serviceAutosave = useAutosave<EditorFormState>({
    value: form,
    enabled: !loading && !loadError,
    delayMs: 800,
    hasContentToCreate,
    onSave: persistForm,
  });

  const hasReflectionContent = useCallback((val: ReflectionFormState) => {
    if (activeRecordIdRef.current) return true;
    return (
      val.whatLearned.trim().length > 0 ||
      val.whatStoodOut.trim().length > 0 ||
      val.howToApply.trim().length > 0 ||
      val.questions.trim().length > 0 ||
      val.prayerNotes.trim().length > 0
    );
  }, []);

  const persistReflection = useCallback(
    async (snapshot: ReflectionFormState) => {
      const serviceId = await ensureServiceRecord();
      await sermonNotesRepository.upsertReflection(serviceId, snapshot);
    },
    [ensureServiceRecord],
  );

  const reflectionAutosave = useAutosave<ReflectionFormState>({
    value: reflectionForm,
    enabled: !loading && !loadError,
    delayMs: 800,
    hasContentToCreate: hasReflectionContent,
    onSave: persistReflection,
  });

  const flushChildSaves = useCallback(async () => {
    if (childTimerRef.current !== null) {
      window.clearTimeout(childTimerRef.current);
      childTimerRef.current = null;
    }

    if (
      dirtyLessonIdsRef.current.size === 0 &&
      dirtyTeachingIdsRef.current.size === 0
    ) {
      return;
    }

    if (childFlushLockRef.current) {
      await childFlushLockRef.current;
      return;
    }

    const run = (async () => {
      setChildAutosaveStatus('saving');
      setChildAutosaveError(null);
      try {
        const lessonIds = Array.from(dirtyLessonIdsRef.current);
        dirtyLessonIdsRef.current.clear();

        for (const lid of lessonIds) {
          const lesson = lessonsRef.current.find((l) => l.id === lid);
          if (lesson) {
            await sermonScriptureRepository.updateLesson(lid, {
              title: lesson.title,
              explanation: lesson.explanation,
              notes: lesson.notes,
            });
          }
        }

        const teachingIds = Array.from(dirtyTeachingIdsRef.current);
        dirtyTeachingIdsRef.current.clear();

        for (const tid of teachingIds) {
          const note = additionalNotesRef.current.find((n) => n.id === tid);
          if (note) {
            await sermonNotesRepository.updateAdditionalNote(tid, {
              category: note.category,
              customCategory: note.customCategory,
              title: note.title,
              content: note.content,
            });
          }
        }

        setChildLastSavedAt(new Date().toISOString());
        if (
          dirtyLessonIdsRef.current.size === 0 &&
          dirtyTeachingIdsRef.current.size === 0
        ) {
          setChildAutosaveStatus('saved');
        } else {
          setChildAutosaveStatus('pending');
        }
      } catch (err) {
        setChildAutosaveError(
          err instanceof Error ? err.message : 'Unable to save notes.',
        );
        setChildAutosaveStatus('error');
      } finally {
        childFlushLockRef.current = null;
      }
    })();

    childFlushLockRef.current = run;
    await run;
  }, []);

  const scheduleChildSave = useCallback(() => {
    setChildAutosaveStatus((prev) => (prev === 'saving' ? prev : 'pending'));
    if (childTimerRef.current !== null) {
      window.clearTimeout(childTimerRef.current);
    }
    childTimerRef.current = window.setTimeout(() => {
      childTimerRef.current = null;
      void flushChildSaves();
    }, 700);
  }, [flushChildSaves]);

  const flushAllSaves = useCallback(async () => {
    await Promise.all([
      serviceAutosave.flushSave(),
      reflectionAutosave.flushSave(),
      flushChildSaves(),
    ]);
  }, [serviceAutosave, reflectionAutosave, flushChildSaves]);

  // Flush child saves on visibility change / pagehide / unmount
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushChildSaves();
      }
    };
    const onPageHide = () => {
      void flushChildSaves();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      if (
        dirtyLessonIdsRef.current.size > 0 ||
        dirtyTeachingIdsRef.current.size > 0
      ) {
        void flushChildSaves();
      }
    };
  }, [flushChildSaves]);

  const markCleanService = serviceAutosave.markClean;
  const markCleanReflection = reflectionAutosave.markClean;

  useEffect(() => {
    if (!id) {
      activeRecordIdRef.current = null;
      const fresh = createEmptyFormState();
      const freshRefl = createEmptyReflectionState();
      setForm(fresh);
      setReflectionForm(freshRefl);
      setMainScripture(null);
      setAdditionalScriptures([]);
      setLessons([]);
      setAdditionalNotes([]);
      setSlides([]);
      markCleanService(fresh);
      markCleanReflection(freshRefl);
      setLoading(false);
      return;
    }

    if (activeRecordIdRef.current === id) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    void (async () => {
      try {
        const record = await serviceRepository.getById(id);
        if (cancelled) return;
        if (!record) {
          setLoadError('This sermon note could not be found or has been deleted.');
          setLoading(false);
          return;
        }
        activeRecordIdRef.current = record.id;
        const loadedState: EditorFormState = {
          title: record.title,
          serviceDate: record.serviceDate,
          serviceType: record.serviceType,
          preacherId: record.preacherId ?? '',
          location: record.location ?? '',
          summaryNotes: record.summaryNotes,
          isDraft: record.isDraft,
        };
        const loadedReflection = await loadServiceExtras(record.id);
        if (cancelled) return;
        setForm(loadedState);
        setReflectionForm(loadedReflection);
        markCleanService(loadedState);
        markCleanReflection(loadedReflection);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load sermon note.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id, markCleanService, markCleanReflection, loadServiceExtras]);

  const selectedPreacher = useMemo(
    () => preachers.find((p) => p.id === form.preacherId) ?? null,
    [preachers, form.preacherId],
  );

  // Unified Autosave Status for top indicator
  const combinedStatus: AutosaveState = useMemo(() => {
    const statuses = [
      serviceAutosave.status,
      reflectionAutosave.status,
      childAutosaveStatus,
    ];
    if (statuses.includes('error')) return 'error';
    if (statuses.includes('saving')) return 'saving';
    if (statuses.includes('pending')) return 'pending';
    if (statuses.includes('saved')) return 'saved';
    return 'idle';
  }, [serviceAutosave.status, reflectionAutosave.status, childAutosaveStatus]);

  const combinedLastSavedAt = useMemo(() => {
    const timestamps = [
      serviceAutosave.lastSavedAt,
      reflectionAutosave.lastSavedAt,
      childLastSavedAt,
    ].filter((t): t is string => Boolean(t));
    if (timestamps.length === 0) return null;
    return timestamps.sort().at(-1) ?? null;
  }, [serviceAutosave.lastSavedAt, reflectionAutosave.lastSavedAt, childLastSavedAt]);

  const combinedError =
    serviceAutosave.errorMessage ||
    reflectionAutosave.errorMessage ||
    childAutosaveError;

  const handleSwitchSection = async (next: EditorSectionKey) => {
    if (next === activeSection) return;
    await flushAllSaves();
    setActiveSection(next);
  };

  const handleBack = async () => {
    await flushAllSaves();
    if (activeRecordIdRef.current && !form.isDraft) {
      navigate(`/sermons/${activeRecordIdRef.current}`);
    } else {
      navigate('/sermons');
    }
  };

  const handleFinishAndSave = async () => {
    setSavingExplicit(true);
    try {
      await flushAllSaves();
      const finalState: EditorFormState = {
        ...form,
        isDraft: false,
      };
      setForm(finalState);
      await persistForm(finalState);
      markCleanService(finalState);
      if (activeRecordIdRef.current) {
        navigate(`/sermons/${activeRecordIdRef.current}`);
      } else {
        navigate('/sermons');
      }
    } finally {
      setSavingExplicit(false);
    }
  };

  const handlePreacherSaved = async (saved: Preacher) => {
    await loadPreachers();
    setForm((prev) => ({ ...prev, preacherId: saved.id }));
  };

  // Scripture handlers
  const handleSaveScripture = async (input: ScriptureInput) => {
    if (!scriptureModal) return;
    const serviceId = await ensureServiceRecord(form);

    if (scriptureModal.kind === 'main') {
      await sermonScriptureRepository.upsertMainScripture(serviceId, input);
    } else if (scriptureModal.kind === 'additional') {
      if (scriptureModal.existing) {
        await sermonScriptureRepository.updateScripture(
          scriptureModal.existing.id,
          input,
        );
      } else {
        await sermonScriptureRepository.addAdditionalScripture(serviceId, input);
      }
    } else if (scriptureModal.kind === 'lesson') {
      if (scriptureModal.existing) {
        await sermonScriptureRepository.updateScripture(
          scriptureModal.existing.id,
          input,
        );
      } else {
        await sermonScriptureRepository.addScriptureToLesson(
          serviceId,
          scriptureModal.lessonId,
          input,
        );
      }
    }

    const res = await sermonScriptureRepository.listByService(serviceId);
    setMainScripture(res.mainScripture);
    setAdditionalScriptures(res.additionalScriptures);
    setLessons(await sermonScriptureRepository.listLessonsByService(serviceId));
    setChildLastSavedAt(new Date().toISOString());
    setChildAutosaveStatus('saved');
  };

  const handleDeleteScripture = async (scriptureId: string) => {
    const serviceId = activeRecordIdRef.current;
    if (!serviceId) return;
    await sermonScriptureRepository.deleteScripture(scriptureId);
    const res = await sermonScriptureRepository.listByService(serviceId);
    setMainScripture(res.mainScripture);
    setAdditionalScriptures(res.additionalScriptures);
  };

  // Lesson handlers
  const handleAddLesson = async (
    title: string,
    explanation: string,
    notes: string,
  ) => {
    const serviceId = await ensureServiceRecord(form);
    const created = await sermonScriptureRepository.createLesson(serviceId, {
      title,
      explanation,
      notes: notes.trim() || null,
    });
    setLessons((prev) => [...prev, created]);
    setChildLastSavedAt(new Date().toISOString());
    setChildAutosaveStatus('saved');
  };

  const handleChangeLesson = (
    lessonId: string,
    patch: { title?: string; explanation?: string; notes?: string },
  ) => {
    setLessons((prev) =>
      prev.map((l) => (l.id === lessonId ? { ...l, ...patch } : l)),
    );
    dirtyLessonIdsRef.current.add(lessonId);
    scheduleChildSave();
  };

  const handleReorderLesson = async (index: number, direction: 'up' | 'down') => {
    const serviceId = activeRecordIdRef.current;
    if (!serviceId) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= lessons.length) return;

    await flushChildSaves();
    const reordered = [...lessons];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const withUpdatedOrder = reordered.map((l, idx) => ({ ...l, sortOrder: idx }));
    setLessons(withUpdatedOrder);

    await sermonScriptureRepository.reorderLessons(
      serviceId,
      withUpdatedOrder.map((l) => l.id),
    );
    setChildLastSavedAt(new Date().toISOString());
    setChildAutosaveStatus('saved');
  };

  const handleDeleteLesson = async (lessonId: string) => {
    dirtyLessonIdsRef.current.delete(lessonId);
    await sermonScriptureRepository.deleteLesson(lessonId);
    setLessons((prev) => prev.filter((l) => l.id !== lessonId));
    setSlides((prev) => prev.filter((s) => s.lessonId !== lessonId));
  };

  const handleRemoveLessonScripture = async (lessonId: string, scriptureId: string) => {
    const serviceId = activeRecordIdRef.current;
    if (!serviceId) return;
    await sermonScriptureRepository.removeScriptureFromLesson(lessonId, scriptureId);
    setLessons(await sermonScriptureRepository.listLessonsByService(serviceId));
  };

  // Additional teaching handlers
  const handleAddTeaching = async (input: {
    category: AdditionalNoteCategory;
    customCategory: string | null;
    title: string;
    content: string;
  }) => {
    const serviceId = await ensureServiceRecord(form);
    const created = await sermonNotesRepository.createAdditionalNote(serviceId, input);
    setAdditionalNotes((prev) => [...prev, created]);
    setChildLastSavedAt(new Date().toISOString());
    setChildAutosaveStatus('saved');
  };

  const handleChangeTeaching = (
    noteId: string,
    patch: Partial<{
      category: AdditionalNoteCategory;
      customCategory: string | null;
      title: string;
      content: string;
    }>,
  ) => {
    setAdditionalNotes((prev) =>
      prev.map((n) => (n.id === noteId ? { ...n, ...patch } : n)),
    );
    dirtyTeachingIdsRef.current.add(noteId);
    scheduleChildSave();
  };

  const handleDeleteTeaching = async (noteId: string) => {
    dirtyTeachingIdsRef.current.delete(noteId);
    await sermonNotesRepository.deleteAdditionalNote(noteId);
    setAdditionalNotes((prev) => prev.filter((n) => n.id !== noteId));
  };

  // Slide & On-device OCR handlers
  const existingSlideHashes = useMemo(
    () =>
      new Set(
        slides
          .map((s) => s.contentHash)
          .filter((h): h is string => Boolean(h)),
      ),
    [slides],
  );

  const runSlideOcr = useCallback(
    async (
      slideId: string,
      filePath: string,
      options: { allowOverwriteManual: boolean } = { allowOverwriteManual: false },
    ) => {
      if (!ocrService.isOnDeviceOcrAvailable()) {
        const outcome = await ocrService.recognizeSlideText(filePath);
        const updated = await slideRepository.recordOcrOutcome(slideId, outcome, options);
        setSlides((prev) => prev.map((s) => (s.id === slideId ? updated : s)));
        return;
      }

      await slideRepository.markOcrProcessing(slideId);
      setSlides((prev) =>
        prev.map((s) =>
          s.id === slideId ? { ...s, ocrStatus: 'processing', ocrError: null } : s,
        ),
      );

      const outcome = await ocrService.recognizeSlideText(filePath);
      const updated = await slideRepository.recordOcrOutcome(slideId, outcome, options);
      setSlides((prev) => prev.map((s) => (s.id === slideId ? updated : s)));
    },
    [],
  );

  const handleSaveStagedSlides = async (
    drafts: Array<{
      bytes: Uint8Array;
      mimeType: string;
      contentHash: string;
      caption: string;
    }>,
  ) => {
    const serviceId = await ensureServiceRecord(form);
    const result = await slideRepository.createSlidesBatch(
      serviceId,
      slideStagingTarget.lessonId,
      drafts,
    );

    if (result.created.length > 0) {
      setSlides((prev) => [...prev, ...result.created]);
      setChildLastSavedAt(new Date().toISOString());
      setChildAutosaveStatus('saved');

      // On native Android, automatically run on-device ML Kit OCR for newly saved slides
      if (ocrService.isOnDeviceOcrAvailable()) {
        for (const createdSlide of result.created) {
          void runSlideOcr(createdSlide.id, createdSlide.filePath);
        }
      }
    }

    return {
      savedCount: result.created.length,
      skippedDuplicateCount: result.skippedDuplicateCount,
    };
  };

  const handleUpdateSlideDetails = async (
    slideId: string,
    payload: { caption: string; ocrText: string },
  ) => {
    const updated = await slideRepository.updateSlideDetails(slideId, payload);
    setSlides((prev) => prev.map((s) => (s.id === slideId ? updated : s)));
    setChildLastSavedAt(new Date().toISOString());
    setChildAutosaveStatus('saved');
  };

  const handleRetrySlideOcr = async (
    slideId: string,
    options: { allowOverwriteManual: boolean } = { allowOverwriteManual: false },
  ) => {
    const target = slides.find((s) => s.id === slideId);
    if (!target) return;
    await runSlideOcr(target.id, target.filePath, options);
  };

  const handleRestoreOriginalSlideOcr = async (slideId: string) => {
    const updated = await slideRepository.restoreOriginalOcrText(slideId);
    setSlides((prev) => prev.map((s) => (s.id === slideId ? updated : s)));
    setChildLastSavedAt(new Date().toISOString());
    setChildAutosaveStatus('saved');
  };

  const handleReorderServiceSlides = async (
    index: number,
    direction: 'up' | 'down',
  ) => {
    const serviceId = activeRecordIdRef.current;
    if (!serviceId) return;
    const serviceSlides = slides.filter((s) => s.lessonId === null);
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= serviceSlides.length) return;

    const reordered = [...serviceSlides];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const updatedServiceSlides = reordered.map((s, idx) => ({ ...s, sortOrder: idx }));
    const lessonOnlySlides = slides.filter((s) => s.lessonId !== null);
    setSlides([...updatedServiceSlides, ...lessonOnlySlides]);

    await slideRepository.reorderSlides(
      serviceId,
      null,
      updatedServiceSlides.map((s) => s.id),
    );
    setChildLastSavedAt(new Date().toISOString());
    setChildAutosaveStatus('saved');
  };

  const handleDeleteSlide = async (slideId: string) => {
    await slideRepository.deleteSlide(slideId);
    setSlides((prev) => prev.filter((s) => s.id !== slideId));
  };

  const viewerScopedSlides = useMemo(() => {
    if (slideViewerState.scopeLessonId === 'all') return slides;
    if (slideViewerState.scopeLessonId === null) {
      return slides.filter((s) => s.lessonId === null);
    }
    return slides.filter((s) => s.lessonId === slideViewerState.scopeLessonId);
  }, [slides, slideViewerState.scopeLessonId]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 rounded-xl bg-[var(--selah-surface)] border border-[var(--selah-border)] animate-pulse" />
        <div className="h-96 rounded-2xl bg-[var(--selah-surface)] border border-[var(--selah-border)] animate-pulse" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-6 space-y-4">
        <h1 className="font-serif-journal text-2xl font-medium">Unable to Open Note</h1>
        <p className="text-sm text-[var(--selah-ink-secondary)]">{loadError}</p>
        <button
          type="button"
          onClick={() => navigate('/sermons')}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--selah-sage)] text-[var(--selah-sage-ink)] text-sm font-medium"
        >
          Return to Sermons
        </button>
      </div>
    );
  }

  const currentSectionIndex = EDITOR_SECTIONS.findIndex(
    (s) => s.key === activeSection,
  );
  const prevSection =
    currentSectionIndex > 0 ? EDITOR_SECTIONS[currentSectionIndex - 1] : null;
  const nextSection =
    currentSectionIndex < EDITOR_SECTIONS.length - 1
      ? EDITOR_SECTIONS[currentSectionIndex + 1]
      : null;

  const scriptureCount =
    (mainScripture ? 1 : 0) + additionalScriptures.length;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Editor Top Bar */}
      <header className="sticky top-0 z-30 -mx-4 px-4 sm:mx-0 sm:px-0 pt-3 pb-2 bg-[var(--selah-canvas)]/95 backdrop-blur-md border-b border-[var(--selah-border)] space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => void handleBack()}
              aria-label="Back to sermons"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-[var(--selah-ink)] transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="min-w-0">
              <h1 className="text-sm font-medium text-[var(--selah-ink)] truncate">
                {form.title.trim() ||
                  (form.isDraft ? 'Service Notes Draft' : 'Editing Sermon')}
              </h1>
              <AutosaveIndicator
                status={combinedStatus}
                lastSavedAt={combinedLastSavedAt}
                errorMessage={combinedError}
              />
            </div>
          </div>

          <button
            type="button"
            disabled={savingExplicit}
            onClick={() => void handleFinishAndSave()}
            className="min-h-[44px] inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] disabled:opacity-60 text-[var(--selah-sage-ink)] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{savingExplicit ? 'Saving...' : 'Finish & Save'}</span>
          </button>
        </div>

        {/* Section Navigation Tabs */}
        <nav
          aria-label="Sermon editor sections"
          className="flex items-center gap-1 overflow-x-auto pb-1 -mx-1 px-1"
        >
          {EDITOR_SECTIONS.map((sec) => {
            const active = activeSection === sec.key;
            let countSuffix = '';
            if (sec.key === 'scriptures' && scriptureCount > 0) {
              countSuffix = ` (${scriptureCount})`;
            } else if (sec.key === 'lessons' && lessons.length > 0) {
              countSuffix = ` (${lessons.length})`;
            } else if (sec.key === 'slides' && slides.length > 0) {
              countSuffix = ` (${slides.length})`;
            } else if (sec.key === 'teachings' && additionalNotes.length > 0) {
              countSuffix = ` (${additionalNotes.length})`;
            }

            return (
              <button
                key={sec.key}
                type="button"
                onClick={() => void handleSwitchSection(sec.key)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--selah-sage)] text-[var(--selah-sage-ink)]'
                    : 'text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]/70'
                }`}
              >
                {sec.label}
                {countSuffix}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Section 1: Service Information & General Notes */}
      {activeSection === 'info' && (
        <div className="space-y-6">
          <section
            aria-labelledby="service-info-heading"
            className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-5"
          >
            <div className="space-y-1">
              <h2
                id="service-info-heading"
                className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
              >
                Service Information
              </h2>
              <p className="text-xs text-[var(--selah-ink-secondary)]">
                Changes save automatically to your local SQLite journal as you write.
              </p>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="sermon-title"
                  className="block text-sm font-medium text-[var(--selah-ink)]"
                >
                  Sermon Title or Topic
                </label>
                <input
                  id="sermon-title"
                  type="text"
                  value={form.title}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  onBlur={() => void serviceAutosave.flushSave()}
                  placeholder="e.g., Abiding in the True Vine"
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] font-serif-journal text-lg text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="service-date"
                    className="block text-sm font-medium text-[var(--selah-ink)]"
                  >
                    Service Date
                  </label>
                  <input
                    id="service-date"
                    type="date"
                    value={form.serviceDate}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, serviceDate: e.target.value }))
                    }
                    onBlur={() => void serviceAutosave.flushSave()}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="service-type"
                    className="block text-sm font-medium text-[var(--selah-ink)]"
                  >
                    Service Type
                  </label>
                  <select
                    id="service-type"
                    value={form.serviceType}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        serviceType: e.target.value as ServiceType,
                      }))
                    }
                    onBlur={() => void serviceAutosave.flushSave()}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                  >
                    {SERVICE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="service-preacher"
                      className="block text-sm font-medium text-[var(--selah-ink)]"
                    >
                      Preacher
                    </label>
                    <div className="flex items-center gap-2">
                      {selectedPreacher && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPreacher(selectedPreacher);
                            setPreacherModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)]"
                        >
                          <Edit2 className="w-3 h-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPreacher(null);
                          setPreacherModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--selah-sage)] dark:text-[#9EC1A8] hover:underline"
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add Preacher</span>
                      </button>
                    </div>
                  </div>

                  <select
                    id="service-preacher"
                    value={form.preacherId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, preacherId: e.target.value }))
                    }
                    onBlur={() => void serviceAutosave.flushSave()}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                  >
                    <option value="">Select a preacher (optional)</option>
                    {preachers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.roleTitle ? ` — ${p.roleTitle}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="service-location"
                    className="block text-sm font-medium text-[var(--selah-ink)]"
                  >
                    Location (Optional)
                  </label>
                  <input
                    id="service-location"
                    type="text"
                    value={form.location}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, location: e.target.value }))
                    }
                    onBlur={() => void serviceAutosave.flushSave()}
                    placeholder="e.g., Main Sanctuary, Grace Church"
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-sm text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)]"
                  />
                </div>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="service-notes-heading"
            className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-3"
          >
            <div className="flex items-baseline justify-between gap-2">
              <label
                id="service-notes-heading"
                htmlFor="service-summary-notes"
                className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
              >
                Overview &amp; General Notes
              </label>
              <span className="text-xs text-[var(--selah-ink-secondary)]">
                Optional summary space
              </span>
            </div>

            <textarea
              id="service-summary-notes"
              rows={8}
              value={form.summaryNotes}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, summaryNotes: e.target.value }))
              }
              onBlur={() => void serviceAutosave.flushSave()}
              placeholder="Write freely during the service—opening remarks, general outline, or quick thoughts..."
              className="w-full px-4 py-3.5 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] text-base leading-relaxed text-[var(--selah-ink)] placeholder:text-[var(--selah-ink-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--selah-sage)] resize-y min-h-[200px]"
            />
          </section>
        </div>
      )}

      {/* Section 2: Main Bible Passage & Additional References */}
      {activeSection === 'scriptures' && (
        <section
          aria-labelledby="main-scripture-heading"
          className="rounded-2xl border border-[var(--selah-border)] bg-[var(--selah-surface)] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2
                id="main-scripture-heading"
                className="font-serif-journal text-xl font-medium text-[var(--selah-ink)]"
              >
                Main Bible Passage
              </h2>
              <p className="text-xs text-[var(--selah-ink-secondary)]">
                Retrieve scripture automatically or record a reference manually.
              </p>
            </div>
            {!mainScripture && (
              <button
                type="button"
                onClick={() => setScriptureModal({ kind: 'main', existing: null })}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--selah-sage)] hover:bg-[var(--selah-sage-hover)] text-[var(--selah-sage-ink)] text-xs font-medium transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Set Main Passage</span>
              </button>
            )}
          </div>

          {mainScripture ? (
            <div className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-serif-journal text-lg font-medium text-[var(--selah-ink)]">
                    {mainScripture.referenceText}
                  </p>
                  <p className="text-xs text-[var(--selah-ink-secondary)]">
                    {mainScripture.translationCode}
                    {mainScripture.sourceAttribution
                      ? ` · ${mainScripture.sourceAttribution}`
                      : ''}
                    {mainScripture.isManuallyEdited ? ' · Manually edited' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setScriptureModal({ kind: 'main', existing: mainScripture })
                    }
                    aria-label="Edit main passage"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteScripture(mainScripture.id)}
                    aria-label="Remove main passage"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {mainScripture.verseText && (
                <p className="font-serif-journal text-sm leading-relaxed text-[var(--selah-ink)]">
                  {mainScripture.verseText}
                </p>
              )}
              {mainScripture.annotation && (
                <p className="text-xs text-[var(--selah-ink-secondary)]">
                  Note: {mainScripture.annotation}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-[var(--selah-ink-secondary)]">
              No main Bible passage selected yet.
            </p>
          )}

          <div className="pt-4 border-t border-[var(--selah-border)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium text-[var(--selah-ink)]">
                Additional Bible References ({additionalScriptures.length})
              </h3>
              <button
                type="button"
                onClick={() => setScriptureModal({ kind: 'additional', existing: null })}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--selah-border)] hover:bg-[var(--selah-subtle)] text-xs font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Reference</span>
              </button>
            </div>

            {additionalScriptures.length === 0 ? (
              <p className="text-xs text-[var(--selah-ink-secondary)]">
                No supporting passages added yet.
              </p>
            ) : (
              <div className="space-y-3">
                {additionalScriptures.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-xl border border-[var(--selah-border)] bg-[var(--selah-canvas)] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-serif-journal text-base font-medium text-[var(--selah-ink)]">
                          {sc.referenceText}
                        </p>
                        <p className="text-xs text-[var(--selah-ink-secondary)]">
                          {sc.translationCode}
                          {sc.sourceAttribution ? ` · ${sc.sourceAttribution}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setScriptureModal({ kind: 'additional', existing: sc })
                          }
                          aria-label={`Edit ${sc.referenceText}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-ink)] hover:bg-[var(--selah-subtle)]"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteScripture(sc.id)}
                          aria-label={`Remove ${sc.referenceText}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[var(--selah-ink-secondary)] hover:text-[var(--selah-danger)] hover:bg-[var(--selah-danger-soft)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {sc.verseText && (
                      <p className="font-serif-journal text-sm leading-relaxed text-[var(--selah-ink)]">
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
          </div>
        </section>
      )}

      {/* Section 3: Individual Sermon Lessons */}
      {activeSection === 'lessons' && (
        <LessonsSection
          lessons={lessons}
          slides={slides}
          onAddLesson={handleAddLesson}
          onChangeLesson={handleChangeLesson}
          onBlurLesson={() => void flushChildSaves()}
          onReorderLesson={handleReorderLesson}
          onDeleteLesson={handleDeleteLesson}
          onOpenLinkScripture={(lessonId, existing) =>
            setScriptureModal({ kind: 'lesson', lessonId, existing })
          }
          onUnlinkScripture={handleRemoveLessonScripture}
          onOpenAttachSlide={(lessonId) =>
            setSlideStagingTarget({ open: true, lessonId })
          }
          onOpenViewSlide={(slideId, lessonSlides) => {
            const target = lessonSlides.find((s) => s.id === slideId);
            setSlideViewerState({
              open: true,
              initialSlideId: slideId,
              scopeLessonId: target?.lessonId ?? 'all',
            });
          }}
        />
      )}

      {/* Section 4: Presentation Slides & OCR */}
      {activeSection === 'slides' && (
        <SlidesSection
          slides={slides}
          lessons={lessons}
          onOpenAttachModal={(lessonId) =>
            setSlideStagingTarget({ open: true, lessonId })
          }
          onOpenViewer={(slideId, scopeSlides) => {
            const first = scopeSlides[0];
            const isAll = scopeSlides.length === slides.length;
            setSlideViewerState({
              open: true,
              initialSlideId: slideId,
              scopeLessonId: isAll ? 'all' : (first?.lessonId ?? null),
            });
          }}
          onReorderServiceSlides={handleReorderServiceSlides}
          onDeleteSlide={handleDeleteSlide}
          onRetryOcr={(slideId) => handleRetrySlideOcr(slideId)}
        />
      )}

      {/* Section 4: Additional Teachings */}
      {activeSection === 'teachings' && (
        <AdditionalTeachingsSection
          notes={additionalNotes}
          onAddNote={handleAddTeaching}
          onChangeNote={handleChangeTeaching}
          onBlurNote={() => void flushChildSaves()}
          onDeleteNote={handleDeleteTeaching}
        />
      )}

      {/* Section 5: Personal Reflections */}
      {activeSection === 'reflections' && (
        <ReflectionsSection
          value={reflectionForm}
          onChange={setReflectionForm}
          onBlur={() => void reflectionAutosave.flushSave()}
        />
      )}

      {/* Bottom Section Stepper */}
      <footer className="flex items-center justify-between gap-3 pt-2 pb-4">
        {prevSection ? (
          <button
            type="button"
            onClick={() => void handleSwitchSection(prevSection.key)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-xs sm:text-sm font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{prevSection.label}</span>
          </button>
        ) : (
          <div />
        )}

        {nextSection && (
          <button
            type="button"
            onClick={() => void handleSwitchSection(nextSection.key)}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--selah-border)] bg-[var(--selah-surface)] hover:bg-[var(--selah-subtle)] text-xs sm:text-sm font-medium text-[var(--selah-ink)] transition-colors whitespace-nowrap"
          >
            <span>Next: {nextSection.label}</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        )}
      </footer>

      <PreacherModal
        open={preacherModalOpen}
        editingPreacher={editingPreacher}
        onClose={() => setPreacherModalOpen(false)}
        onSaved={(saved) => void handlePreacherSaved(saved)}
        onSelectExisting={(existing) =>
          setForm((prev) => ({ ...prev, preacherId: existing.id }))
        }
      />

      <ScripturePickerModal
        open={scriptureModal !== null}
        title={
          scriptureModal?.kind === 'main'
            ? 'Main Bible Passage'
            : scriptureModal?.kind === 'lesson'
              ? 'Lesson Bible Passage'
              : 'Additional Bible Reference'
        }
        defaultTranslation={preferences.defaultTranslation || 'WEB'}
        isMain={scriptureModal?.kind === 'main'}
        editingScripture={scriptureModal?.existing ?? null}
        onClose={() => setScriptureModal(null)}
        onSave={handleSaveScripture}
      />

      <SlideStagingModal
        open={slideStagingTarget.open}
        scopeLabel={
          slideStagingTarget.lessonId
            ? `Attaching to lesson: ${
                lessons.find((l) => l.id === slideStagingTarget.lessonId)?.title.trim() ||
                'Selected Lesson'
              }`
            : 'Attaching to sermon presentation slides'
        }
        existingHashes={existingSlideHashes}
        onClose={() => setSlideStagingTarget({ open: false, lessonId: null })}
        onSaveSlides={handleSaveStagedSlides}
      />

      <SlideViewerModal
        open={slideViewerState.open}
        slides={viewerScopedSlides}
        initialSlideId={slideViewerState.initialSlideId}
        onClose={() =>
          setSlideViewerState({
            open: false,
            initialSlideId: null,
            scopeLessonId: 'all',
          })
        }
        onSaveDetails={handleUpdateSlideDetails}
        onRetryOcr={handleRetrySlideOcr}
        onRestoreOriginalOcr={handleRestoreOriginalSlideOcr}
        onDeleteSlide={handleDeleteSlide}
      />
    </div>
  );
}
