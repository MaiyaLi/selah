import { Capacitor } from '@capacitor/core';
import {
  Camera,
  CameraErrorCode,
  EncodingType,
  MediaTypeSelection,
  type MediaResult,
} from '@capacitor/camera';
import { generateUuid } from '../../utils/id';
import { filesystemService, mimeFromFormat } from '../files/filesystemService';

export interface CapturedSlideCandidate {
  tempId: string;
  bytes: Uint8Array;
  mimeType: string;
  fileSize: number;
  contentHash: string;
  previewUrl: string;
  originalName: string;
}

export class CameraCancelledError extends Error {
  constructor(message = 'Photo selection was cancelled.') {
    super(message);
    this.name = 'CameraCancelledError';
  }
}

export class CameraPermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CameraPermissionError';
  }
}

function getCapacitorErrorCode(err: unknown): string | null {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

function createBlobPreviewUrl(bytes: Uint8Array, mimeType: string): string {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const blob = new Blob([copy], { type: mimeType });
  return URL.createObjectURL(blob);
}

async function mediaResultToCandidate(
  result: MediaResult,
  fallbackName: string,
): Promise<CapturedSlideCandidate> {
  const sourceUri = result.webPath || result.uri;
  if (!sourceUri) {
    throw new Error('The selected image did not provide a readable file path.');
  }

  const fallbackMime = mimeFromFormat(result.metadata?.format);
  const { bytes, mimeType } = await filesystemService.readSourceUriToBytes(
    sourceUri,
    fallbackMime,
  );
  const contentHash = await filesystemService.computeFileHash(bytes);
  const previewUrl = createBlobPreviewUrl(bytes, mimeType);

  return {
    tempId: generateUuid(),
    bytes,
    mimeType,
    fileSize: bytes.byteLength,
    contentHash,
    previewUrl,
    originalName: fallbackName,
  };
}

export const cameraService = {
  isNativeCameraAvailable(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Camera');
  },

  async ensureNativePermission(kind: 'camera' | 'photos'): Promise<void> {
    const status = await Camera.checkPermissions();
    const current = kind === 'camera' ? status.camera : status.photos;
    if (current === 'granted' || current === 'limited') {
      return;
    }

    const updated = await Camera.requestPermissions({ permissions: [kind] });
    const after = kind === 'camera' ? updated.camera : updated.photos;
    if (after !== 'granted' && after !== 'limited') {
      throw new CameraPermissionError(
        kind === 'camera'
          ? 'Camera access was denied. Please enable Camera permission in Android Settings to photograph presentation slides.'
          : 'Photo library access was denied. Please enable Photos permission in Android Settings to attach slides.',
      );
    }
  },

  async captureFromNativeCamera(): Promise<CapturedSlideCandidate> {
    if (!this.isNativeCameraAvailable()) {
      throw new Error(
        'Native Android camera plugin is unavailable in browser preview. Use browser file/camera upload instead.',
      );
    }

    await this.ensureNativePermission('camera');

    try {
      const result = await Camera.takePhoto({
        quality: 95,
        correctOrientation: true,
        encodingType: EncodingType.JPEG,
        editable: 'no',
        saveToGallery: false,
        includeMetadata: true,
      });
      return await mediaResultToCandidate(result, `slide-${Date.now()}.jpg`);
    } catch (err) {
      const code = getCapacitorErrorCode(err);
      if (code === CameraErrorCode.TakePhotoCancelled) {
        throw new CameraCancelledError('Camera capture was cancelled.');
      }
      if (code === CameraErrorCode.CameraPermissionDenied) {
        throw new CameraPermissionError(
          'Camera permission was denied. Enable Camera access in Android Settings.',
        );
      }
      if (code === CameraErrorCode.NoCameraAvailable) {
        throw new Error('No camera hardware is available on this device.');
      }
      throw err instanceof Error ? err : new Error('Failed to capture slide photograph.');
    }
  },

  async pickMultipleFromNativeGallery(): Promise<CapturedSlideCandidate[]> {
    if (!this.isNativeCameraAvailable()) {
      throw new Error(
        'Native Android photo gallery picker is unavailable in browser preview. Use browser file selection instead.',
      );
    }

    await this.ensureNativePermission('photos');

    try {
      const picked = await Camera.chooseFromGallery({
        mediaType: MediaTypeSelection.Photo,
        allowMultipleSelection: true,
        limit: 0,
        quality: 95,
        correctOrientation: true,
        includeMetadata: true,
      });

      const candidates: CapturedSlideCandidate[] = [];
      for (let i = 0; i < picked.results.length; i += 1) {
        const item = picked.results[i];
        candidates.push(
          await mediaResultToCandidate(item, `gallery-slide-${i + 1}.jpg`),
        );
      }
      return candidates;
    } catch (err) {
      const code = getCapacitorErrorCode(err);
      if (code === CameraErrorCode.ChooseMediaCancelled) {
        throw new CameraCancelledError('Gallery selection was cancelled.');
      }
      if (code === CameraErrorCode.GalleryPermissionDenied) {
        throw new CameraPermissionError(
          'Photo gallery permission was denied. Enable Photos access in Android Settings.',
        );
      }
      throw err instanceof Error
        ? err
        : new Error('Failed to pick slide images from the gallery.');
    }
  },

  async processBrowserFiles(fileList: FileList | File[]): Promise<CapturedSlideCandidate[]> {
    const files = Array.from(fileList);
    const candidates: CapturedSlideCandidate[] = [];

    for (const file of files) {
      const isImage =
        file.type.startsWith('image/') ||
        /\.(jpe?g|png|webp|gif|heic|heif|bmp)$/i.test(file.name);
      if (!isImage) {
        continue;
      }

      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (bytes.byteLength === 0) {
        continue;
      }

      const mimeType = file.type || 'image/jpeg';
      const contentHash = await filesystemService.computeFileHash(bytes);
      const previewUrl = createBlobPreviewUrl(bytes, mimeType);

      candidates.push({
        tempId: generateUuid(),
        bytes,
        mimeType,
        fileSize: bytes.byteLength,
        contentHash,
        previewUrl,
        originalName: file.name || 'slide.jpg',
      });
    }

    return candidates;
  },
};
