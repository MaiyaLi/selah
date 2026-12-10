import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { generateUuid } from '../../utils/id';

const SLIDES_ROOT_DIR = 'selah_slides';
const EXPORTS_DIR = 'selah_exports';
const WEB_FILES_DB_NAME = 'selah_slide_files';
const WEB_FILES_STORE = 'files';

interface WebStoredSlideFile {
  path: string;
  bytes: ArrayBuffer;
  mimeType: string;
  size: number;
  createdAt: string;
}

export interface StoredSlideBinary {
  path: string;
  bytes: Uint8Array;
  mimeType: string;
  size: number;
}

export interface SlidePreviewResult {
  exists: boolean;
  url: string | null;
  isObjectUrl: boolean;
  error?: string;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...chunk));
  }
  return btoa(parts.join(''));
}

function base64ToUint8(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function mimeFromFilePath(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.heif')) return 'image/heif';
  return 'image/jpeg';
}

function validateSafeSlidePath(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (
    !normalized.startsWith(`${SLIDES_ROOT_DIR}/`) ||
    normalized.includes('..') ||
    normalized.length > 260
  ) {
    throw new Error(`Unsafe or invalid slide file path: ${relativePath}`);
  }
  return normalized;
}

function openWebFileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB file storage is unavailable in this environment.'));
      return;
    }
    const request = indexedDB.open(WEB_FILES_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(WEB_FILES_STORE)) {
        db.createObjectStore(WEB_FILES_STORE, { keyPath: 'path' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Unable to open slide file store.'));
  });
}

async function webPutFile(record: WebStoredSlideFile): Promise<void> {
  const db = await openWebFileDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(WEB_FILES_STORE, 'readwrite');
    tx.objectStore(WEB_FILES_STORE).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save slide file to local storage.'));
    };
  });
}

async function webGetFile(path: string): Promise<WebStoredSlideFile | null> {
  const db = await openWebFileDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WEB_FILES_STORE, 'readonly');
    const req = tx.objectStore(WEB_FILES_STORE).get(path);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as WebStoredSlideFile | undefined) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to read slide file from local storage.'));
    };
  });
}

async function webGetAllFiles(): Promise<WebStoredSlideFile[]> {
  const db = await openWebFileDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WEB_FILES_STORE, 'readonly');
    const req = tx.objectStore(WEB_FILES_STORE).getAll();
    req.onsuccess = () => {
      db.close();
      resolve((req.result as WebStoredSlideFile[] | undefined) ?? []);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to enumerate slide files.'));
    };
  });
}

async function webDeleteFile(path: string): Promise<void> {
  const db = await openWebFileDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(WEB_FILES_STORE, 'readwrite');
    tx.objectStore(WEB_FILES_STORE).delete(path);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete slide file from local storage.'));
    };
  });
}

async function webDeleteByPrefix(prefix: string): Promise<void> {
  const db = await openWebFileDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(WEB_FILES_STORE, 'readwrite');
    const store = tx.objectStore(WEB_FILES_STORE);
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
        cursor.delete();
      }
      cursor.continue();
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clean up slide files.'));
    };
  });
}

async function webClearAllFiles(): Promise<void> {
  const db = await openWebFileDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(WEB_FILES_STORE, 'readwrite');
    tx.objectStore(WEB_FILES_STORE).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear slide files.'));
    };
  });
}

function triggerBrowserDownload(filename: string, bytes: Uint8Array, mimeType: string): void {
  const blob = new Blob([toArrayBuffer(bytes)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function extensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('heic')) return 'heic';
  if (lower.includes('heif')) return 'heif';
  return 'jpg';
}

export function mimeFromFormat(format: string | undefined): string {
  const lower = (format || 'jpeg').toLowerCase();
  if (lower === 'png') return 'image/png';
  if (lower === 'webp') return 'image/webp';
  if (lower === 'gif') return 'image/gif';
  if (lower === 'heic') return 'image/heic';
  return 'image/jpeg';
}

export const filesystemService = {
  isNativeDirectoryAvailable(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Filesystem');
  },

  getSlidesDirectoryName(): string {
    return SLIDES_ROOT_DIR;
  },

  async computeFileHash(bytes: Uint8Array): Promise<string> {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(bytes));
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    let h1 = 0x811c9dc5;
    let h2 = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i += 1) {
      h1 ^= bytes[i];
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= bytes[bytes.length - 1 - i];
      h2 = Math.imul(h2, 0x01000193);
    }
    return `fnv-${bytes.length}-${(h1 >>> 0).toString(16)}-${(h2 >>> 0).toString(16)}`;
  },

  async readSourceUriToBytes(
    uriOrWebPath: string,
    fallbackMime = 'image/jpeg',
  ): Promise<{ bytes: Uint8Array; mimeType: string }> {
    if (
      uriOrWebPath.startsWith('blob:') ||
      uriOrWebPath.startsWith('http') ||
      uriOrWebPath.startsWith('data:') ||
      uriOrWebPath.startsWith('/')
    ) {
      const response = await fetch(uriOrWebPath);
      if (!response.ok) {
        throw new Error('Could not read the selected image file.');
      }
      const blob = await response.blob();
      const buffer = await blob.arrayBuffer();
      return {
        bytes: new Uint8Array(buffer),
        mimeType: blob.type || fallbackMime,
      };
    }

    if (this.isNativeDirectoryAvailable()) {
      const result = await Filesystem.readFile({ path: uriOrWebPath });
      if (typeof result.data === 'string') {
        return {
          bytes: base64ToUint8(result.data),
          mimeType: fallbackMime,
        };
      }
      const buffer = await result.data.arrayBuffer();
      return {
        bytes: new Uint8Array(buffer),
        mimeType: result.data.type || fallbackMime,
      };
    }

    throw new Error('Unable to read the selected image source on this platform.');
  },

  async saveSlideFile(
    serviceId: string,
    bytes: Uint8Array,
    mimeType: string,
  ): Promise<{ filePath: string; fileSize: number }> {
    const ext = extensionFromMime(mimeType);
    const filename = `${generateUuid()}.${ext}`;
    const relativePath = `${SLIDES_ROOT_DIR}/${serviceId}/${filename}`;
    await this.writeSlideFileAtExactPath(relativePath, bytes, mimeType);
    return {
      filePath: relativePath,
      fileSize: bytes.byteLength,
    };
  },

  async writeSlideFileAtExactPath(
    relativePath: string,
    bytes: Uint8Array,
    mimeType: string,
  ): Promise<void> {
    const safePath = validateSafeSlidePath(relativePath);
    if (this.isNativeDirectoryAvailable()) {
      await Filesystem.writeFile({
        directory: Directory.Data,
        path: safePath,
        data: uint8ToBase64(bytes),
        recursive: true,
      });
      return;
    }

    await webPutFile({
      path: safePath,
      bytes: toArrayBuffer(bytes),
      mimeType: mimeType || mimeFromFilePath(safePath),
      size: bytes.byteLength,
      createdAt: new Date().toISOString(),
    });
  },

  async readSlideBytes(
    filePath: string,
  ): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
    if (!filePath) return null;
    if (this.isNativeDirectoryAvailable()) {
      try {
        const res = await Filesystem.readFile({
          directory: Directory.Data,
          path: filePath,
        });
        const bytes =
          typeof res.data === 'string'
            ? base64ToUint8(res.data)
            : new Uint8Array(await res.data.arrayBuffer());
        return {
          bytes,
          mimeType: mimeFromFilePath(filePath),
        };
      } catch {
        return null;
      }
    }

    try {
      const stored = await webGetFile(filePath);
      if (!stored) return null;
      return {
        bytes: new Uint8Array(stored.bytes),
        mimeType: stored.mimeType || mimeFromFilePath(filePath),
      };
    } catch {
      return null;
    }
  },

  async listAllSlideFiles(): Promise<StoredSlideBinary[]> {
    if (this.isNativeDirectoryAvailable()) {
      const collected: StoredSlideBinary[] = [];
      const walk = async (dirPath: string) => {
        try {
          const listing = await Filesystem.readdir({
            directory: Directory.Data,
            path: dirPath,
          });
          for (const entry of listing.files) {
            const childPath = `${dirPath}/${entry.name}`;
            if (entry.type === 'directory') {
              await walk(childPath);
            } else {
              const read = await this.readSlideBytes(childPath);
              if (read) {
                collected.push({
                  path: childPath,
                  bytes: read.bytes,
                  mimeType: read.mimeType,
                  size: read.bytes.byteLength,
                });
              }
            }
          }
        } catch {
          // Directory may not exist yet
        }
      };
      await walk(SLIDES_ROOT_DIR);
      return collected;
    }

    try {
      const all = await webGetAllFiles();
      return all.map((entry) => ({
        path: entry.path,
        bytes: new Uint8Array(entry.bytes),
        mimeType: entry.mimeType || mimeFromFilePath(entry.path),
        size: entry.size,
      }));
    } catch {
      return [];
    }
  },

  async getSlidesTotalSizeBytes(): Promise<number> {
    if (this.isNativeDirectoryAvailable()) {
      let total = 0;
      const walk = async (dirPath: string) => {
        try {
          const listing = await Filesystem.readdir({
            directory: Directory.Data,
            path: dirPath,
          });
          for (const entry of listing.files) {
            const childPath = `${dirPath}/${entry.name}`;
            if (entry.type === 'directory') {
              await walk(childPath);
            } else {
              total += Number(entry.size ?? 0);
            }
          }
        } catch {
          // Directory does not exist yet
        }
      };
      await walk(SLIDES_ROOT_DIR);
      return total;
    }

    try {
      const all = await webGetAllFiles();
      return all.reduce((sum, entry) => sum + Number(entry.size ?? entry.bytes.byteLength), 0);
    } catch {
      return 0;
    }
  },

  async clearAllSlideFiles(): Promise<void> {
    if (this.isNativeDirectoryAvailable()) {
      try {
        await Filesystem.rmdir({
          directory: Directory.Data,
          path: SLIDES_ROOT_DIR,
          recursive: true,
        });
      } catch {
        // Directory may not exist
      }
      return;
    }

    try {
      await webClearAllFiles();
    } catch {
      // Ignore if store unavailable
    }
  },

  async fileExists(filePath: string): Promise<boolean> {
    if (!filePath) return false;
    if (this.isNativeDirectoryAvailable()) {
      try {
        await Filesystem.stat({
          directory: Directory.Data,
          path: filePath,
        });
        return true;
      } catch {
        return false;
      }
    }

    try {
      const stored = await webGetFile(filePath);
      return stored !== null;
    } catch {
      return false;
    }
  },

  async getNativeFileUri(filePath: string): Promise<string | null> {
    if (!this.isNativeDirectoryAvailable()) return null;
    try {
      const res = await Filesystem.getUri({
        directory: Directory.Data,
        path: filePath,
      });
      return res.uri;
    } catch {
      return null;
    }
  },

  async readSlidePreviewUrl(filePath: string): Promise<SlidePreviewResult> {
    if (!filePath) {
      return {
        exists: false,
        url: null,
        isObjectUrl: false,
        error: 'Slide file path is empty.',
      };
    }

    if (this.isNativeDirectoryAvailable()) {
      try {
        await Filesystem.stat({
          directory: Directory.Data,
          path: filePath,
        });
        const uriRes = await Filesystem.getUri({
          directory: Directory.Data,
          path: filePath,
        });
        return {
          exists: true,
          url: Capacitor.convertFileSrc(uriRes.uri),
          isObjectUrl: false,
        };
      } catch {
        return {
          exists: false,
          url: null,
          isObjectUrl: false,
          error: 'Image file could not be found in app storage.',
        };
      }
    }

    try {
      const stored = await webGetFile(filePath);
      if (!stored) {
        return {
          exists: false,
          url: null,
          isObjectUrl: false,
          error: 'Image file is missing from local browser storage.',
        };
      }
      const blob = new Blob([stored.bytes], {
        type: stored.mimeType || 'image/jpeg',
      });
      return {
        exists: true,
        url: URL.createObjectURL(blob),
        isObjectUrl: true,
      };
    } catch (err) {
      return {
        exists: false,
        url: null,
        isObjectUrl: false,
        error:
          err instanceof Error
            ? err.message
            : 'Unable to read slide image from local storage.',
      };
    }
  },

  async deleteSlideFile(filePath: string): Promise<void> {
    if (!filePath) return;
    if (this.isNativeDirectoryAvailable()) {
      try {
        await Filesystem.deleteFile({
          directory: Directory.Data,
          path: filePath,
        });
      } catch {
        // Ignore already-deleted files cleanly
      }
      return;
    }

    try {
      await webDeleteFile(filePath);
    } catch {
      // Ignore already-deleted files cleanly
    }
  },

  async deleteServiceSlideDirectory(serviceId: string): Promise<void> {
    const dirPath = `${SLIDES_ROOT_DIR}/${serviceId}`;
    if (this.isNativeDirectoryAvailable()) {
      try {
        await Filesystem.rmdir({
          directory: Directory.Data,
          path: dirPath,
          recursive: true,
        });
      } catch {
        // Directory may not exist if no slides were attached
      }
      return;
    }

    try {
      await webDeleteByPrefix(`${dirPath}/`);
    } catch {
      // Ignore cleanup errors if store unavailable
    }
  },

  async saveExportFile(
    filename: string,
    bytes: Uint8Array,
    mimeType: string,
  ): Promise<{ savedPath: string | null; method: 'native' | 'web' }> {
    if (this.isNativeDirectoryAvailable()) {
      const relativePath = `${EXPORTS_DIR}/${filename}`;
      const writeRes = await Filesystem.writeFile({
        directory: Directory.Documents,
        path: relativePath,
        data: uint8ToBase64(bytes),
        recursive: true,
      });
      return { savedPath: writeRes.uri, method: 'native' };
    }

    triggerBrowserDownload(filename, bytes, mimeType);
    return { savedPath: filename, method: 'web' };
  },

  async shareExportFile(
    filename: string,
    bytes: Uint8Array,
    mimeType: string,
    title: string,
  ): Promise<{ shared: boolean; method: 'native-share' | 'web-share' | 'download' }> {
    if (this.isNativeDirectoryAvailable()) {
      const cachePath = `${EXPORTS_DIR}/${filename}`;
      await Filesystem.writeFile({
        directory: Directory.Cache,
        path: cachePath,
        data: uint8ToBase64(bytes),
        recursive: true,
      });
      const uriRes = await Filesystem.getUri({
        directory: Directory.Cache,
        path: cachePath,
      });
      await Share.share({
        title,
        url: uriRes.uri,
        files: [uriRes.uri],
        dialogTitle: title,
      });
      return { shared: true, method: 'native-share' };
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([toArrayBuffer(bytes)], filename, { type: mimeType });
        if (
          typeof navigator.canShare !== 'function' ||
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            title,
            files: [file],
          });
          return { shared: true, method: 'web-share' };
        }
      } catch (err) {
        // If user cancelled native share, surface cleanly; otherwise fall back to download
        if (err instanceof Error && err.name === 'AbortError') {
          return { shared: false, method: 'web-share' };
        }
      }
    }

    triggerBrowserDownload(filename, bytes, mimeType);
    return { shared: true, method: 'download' };
  },
};
