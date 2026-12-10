import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { filesystemService } from '../../services/files/filesystemService';

interface SlideImageProps {
  filePath: string;
  alt: string;
  className?: string;
}

export function SlideImage({ filePath, alt, className = '' }: SlideImageProps) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [missingMessage, setMissingMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrlToRevoke: string | null = null;

    setStatus('loading');
    setSrcUrl(null);
    setMissingMessage(null);

    void (async () => {
      const result = await filesystemService.readSlidePreviewUrl(filePath);
      if (cancelled) {
        if (result.isObjectUrl && result.url) {
          URL.revokeObjectURL(result.url);
        }
        return;
      }

      if (result.exists && result.url) {
        if (result.isObjectUrl) {
          objectUrlToRevoke = result.url;
        }
        setSrcUrl(result.url);
        setStatus('ready');
      } else {
        setMissingMessage(
          result.error || 'Slide image file is missing from local storage.',
        );
        setStatus('missing');
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    };
  }, [filePath]);

  if (status === 'loading') {
    return (
      <div
        className={`flex items-center justify-center bg-[var(--selah-subtle)]/50 animate-pulse ${className}`}
        aria-label="Loading slide image"
      />
    );
  }

  if (status === 'missing' || !srcUrl) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 p-4 text-center bg-[var(--selah-subtle)]/40 text-[var(--selah-ink-secondary)] ${className}`}
      >
        <ImageOff className="w-6 h-6 opacity-70" aria-hidden="true" />
        <p className="text-xs leading-snug max-w-[26ch]">
          {missingMessage || 'Slide image unavailable'}
        </p>
      </div>
    );
  }

  return (
    <img
      src={srcUrl}
      alt={alt}
      className={className}
      onError={() => {
        setStatus('missing');
        setMissingMessage('Slide image could not be decoded.');
      }}
    />
  );
}
