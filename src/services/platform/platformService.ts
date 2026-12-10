import { Capacitor } from '@capacitor/core';

export interface PlatformCapabilities {
  isNative: boolean;
  platform: 'android' | 'ios' | 'web';
  sqliteEngine: string;
  cameraAvailable: boolean;
  filesystemAvailable: boolean;
  mlKitOcrAvailable: boolean;
}

export function getPlatformCapabilities(): PlatformCapabilities {
  const isNative = Capacitor.isNativePlatform();
  const rawPlatform = Capacitor.getPlatform();
  const platform: 'android' | 'ios' | 'web' =
    rawPlatform === 'android' || rawPlatform === 'ios' ? rawPlatform : 'web';

  return {
    isNative,
    platform,
    sqliteEngine: isNative
      ? 'Capacitor SQLite (Native Android)'
      : 'SQLite WASM (IndexedDB)',
    cameraAvailable: isNative && Capacitor.isPluginAvailable('Camera'),
    filesystemAvailable: isNative && Capacitor.isPluginAvailable('Filesystem'),
    mlKitOcrAvailable: isNative && Capacitor.isPluginAvailable('TextRecognition'),
  };
}
