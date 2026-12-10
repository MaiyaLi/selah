import { Capacitor } from '@capacitor/core';
import {
  Script,
  TextRecognition,
  type ProcessImageResult,
  type TextBlock,
} from '@capacitor-mlkit/text-recognition';
import { filesystemService } from '../files/filesystemService';

export interface OcrRecognitionOutcome {
  status: 'completed' | 'failed';
  text: string;
  blockCount: number;
  errorMessage?: string;
  unavailableOnPlatform?: boolean;
}

function orderBlocksInReadingOrder(result: ProcessImageResult): string {
  const blocks = result.blocks ?? [];
  if (blocks.length === 0) {
    return (result.text || '').trim();
  }

  const hasBoxes = blocks.every((b) => Boolean(b.boundingBox));
  if (!hasBoxes) {
    return (result.text || blocks.map((b) => b.text).join('\n\n')).trim();
  }

  const ROW_BAND_TOLERANCE = 22;
  const sortedBlocks: TextBlock[] = [...blocks].sort((a, b) => {
    const aBox = a.boundingBox!;
    const bBox = b.boundingBox!;
    if (Math.abs(aBox.top - bBox.top) <= ROW_BAND_TOLERANCE) {
      return aBox.left - bBox.left;
    }
    return aBox.top - bBox.top;
  });

  const blockTexts = sortedBlocks
    .map((block) => {
      if (block.lines && block.lines.length > 0 && block.lines.every((l) => Boolean(l.boundingBox))) {
        const sortedLines = [...block.lines].sort((a, b) => {
          const aTop = a.boundingBox!.top;
          const bTop = b.boundingBox!.top;
          if (Math.abs(aTop - bTop) <= 10) {
            return a.boundingBox!.left - b.boundingBox!.left;
          }
          return aTop - bTop;
        });
        return sortedLines.map((l) => l.text.trim()).filter(Boolean).join('\n');
      }
      return block.text.trim();
    })
    .filter(Boolean);

  return blockTexts.join('\n\n').trim();
}

/**
 * On-device OCR powered exclusively by Google ML Kit Text Recognition on Android.
 * Never uploads private sermon images to external servers or generative AI services.
 */
export const ocrService = {
  isOnDeviceOcrAvailable(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('TextRecognition');
  },

  async recognizeSlideText(relativeFilePath: string): Promise<OcrRecognitionOutcome> {
    if (!this.isOnDeviceOcrAvailable()) {
      return {
        status: 'failed',
        text: '',
        blockCount: 0,
        unavailableOnPlatform: true,
        errorMessage:
          'On-device Google ML Kit Text Recognition runs only on Android devices. In browser preview, type or edit slide text manually.',
      };
    }

    const exists = await filesystemService.fileExists(relativeFilePath);
    if (!exists) {
      return {
        status: 'failed',
        text: '',
        blockCount: 0,
        errorMessage: 'The slide image file could not be found in local device storage.',
      };
    }

    const nativeUri = await filesystemService.getNativeFileUri(relativeFilePath);
    if (!nativeUri) {
      return {
        status: 'failed',
        text: '',
        blockCount: 0,
        errorMessage: 'Could not resolve local file URI for on-device text recognition.',
      };
    }

    try {
      const result = await TextRecognition.processImage({
        path: nativeUri,
        script: Script.Latin,
      });

      const formattedText = orderBlocksInReadingOrder(result);
      return {
        status: 'completed',
        text: formattedText,
        blockCount: result.blocks?.length ?? (formattedText ? 1 : 0),
      };
    } catch (err) {
      return {
        status: 'failed',
        text: '',
        blockCount: 0,
        errorMessage:
          err instanceof Error
            ? err.message
            : 'On-device text recognition failed to process this slide.',
      };
    }
  },
};
