import { useCallback, useEffect, useRef, useState } from 'react';
import type { AutosaveState } from '../types/domain';

interface UseAutosaveOptions<T> {
  value: T;
  enabled: boolean;
  delayMs?: number;
  hasContentToCreate: (val: T) => boolean;
  onSave: (val: T) => Promise<void>;
}

interface UseAutosaveReturn<T> {
  status: AutosaveState;
  lastSavedAt: string | null;
  errorMessage: string | null;
  isDirty: boolean;
  markClean: (snapshot?: T) => void;
  flushSave: () => Promise<boolean>;
}

export function useAutosave<T>({
  value,
  enabled,
  delayMs = 800,
  hasContentToCreate,
  onSave,
}: UseAutosaveOptions<T>): UseAutosaveReturn<T> {
  const [status, setStatus] = useState<AutosaveState>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const latestValueRef = useRef<T>(value);
  const lastSavedJsonRef = useRef<string>(JSON.stringify(value));
  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const queuedAfterFlightRef = useRef<boolean>(false);

  latestValueRef.current = value;

  const markClean = useCallback((snapshot?: T) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (snapshot !== undefined) {
      latestValueRef.current = snapshot;
    }
    const serialized = JSON.stringify(
      snapshot !== undefined ? snapshot : latestValueRef.current,
    );
    lastSavedJsonRef.current = serialized;
    setIsDirty(false);
    setStatus('idle');
    setErrorMessage(null);
  }, []);

  const executeSave = useCallback(async (): Promise<boolean> => {
    if (inFlightRef.current) {
      queuedAfterFlightRef.current = true;
      return inFlightRef.current;
    }

    const snapshot = latestValueRef.current;
    const serialized = JSON.stringify(snapshot);
    if (serialized === lastSavedJsonRef.current) {
      setIsDirty(false);
      return true;
    }

    if (!hasContentToCreate(snapshot)) {
      return true;
    }

    const run = (async () => {
      setStatus('saving');
      setErrorMessage(null);
      try {
        await onSave(snapshot);
        lastSavedJsonRef.current = serialized;
        setLastSavedAt(new Date().toISOString());
        if (JSON.stringify(latestValueRef.current) === serialized) {
          setIsDirty(false);
          setStatus('saved');
        } else {
          setIsDirty(true);
          setStatus('pending');
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not save changes.';
        setErrorMessage(msg);
        setStatus('error');
        return false;
      } finally {
        inFlightRef.current = null;
        if (queuedAfterFlightRef.current) {
          queuedAfterFlightRef.current = false;
          void executeSave();
        }
      }
    })();

    inFlightRef.current = run;
    return run;
  }, [hasContentToCreate, onSave]);

  const flushSave = useCallback(async (): Promise<boolean> => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!enabled) return true;
    return executeSave();
  }, [enabled, executeSave]);

  useEffect(() => {
    if (!enabled) return;
    const serialized = JSON.stringify(value);
    if (serialized === lastSavedJsonRef.current) {
      setIsDirty(false);
      return;
    }

    setIsDirty(true);
    setStatus((prev) => (prev === 'saving' ? prev : 'pending'));

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void executeSave();
    }, delayMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [value, enabled, delayMs, executeSave]);

  // Flush when page becomes hidden or user navigates away
  useEffect(() => {
    if (!enabled) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushSave();
      }
    };

    const handlePageHide = () => {
      void flushSave();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      if (JSON.stringify(latestValueRef.current) !== lastSavedJsonRef.current) {
        void flushSave();
      }
    };
  }, [enabled, flushSave]);

  return {
    status,
    lastSavedAt,
    errorMessage,
    isDirty,
    markClean,
    flushSave,
  };
}
