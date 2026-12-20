import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface UploadResult {
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  adapter: 'local' | 's3';
}

export interface StorageAdapter {
  saveImage(buffer: Buffer, mimeType: string): Promise<UploadResult>;
}

const ALLOWED_MIMES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export const MAX_IMAGE_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

export function detectImageMime(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // PNG signature
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  // JPEG signature
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // WEBP signature ("RIFF"...."WEBP")
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export const UPLOAD_BASE_DIR = path.resolve(process.cwd(), 'uploads');

class LocalStorageAdapter implements StorageAdapter {
  async saveImage(buffer: Buffer, mimeType: string): Promise<UploadResult> {
    const ext = ALLOWED_MIMES[mimeType];
    if (!ext) {
      throw new Error('Unsupported image MIME type.');
    }
    await fs.mkdir(UPLOAD_BASE_DIR, { recursive: true });
    const fileName = `${crypto.randomUUID()}.${ext}`;
    const resolvedPath = path.resolve(UPLOAD_BASE_DIR, fileName);
    if (!resolvedPath.startsWith(UPLOAD_BASE_DIR + path.sep)) {
      throw new Error('Invalid upload target path.');
    }
    await fs.writeFile(resolvedPath, buffer);
    return {
      url: `/uploads/${fileName}`,
      fileName,
      mimeType,
      sizeBytes: buffer.length,
      adapter: 'local',
    };
  }
}

export function getStorageAdapter(): StorageAdapter {
  // Replace with S3-compatible adapter when STORAGE_ADAPTER=s3 & bucket env vars are set
  return new LocalStorageAdapter();
}

export function parseBase64ImageDataUrl(dataUrl: string): { buffer: Buffer; claimedMime: string } {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Invalid image data URL. Only PNG, JPEG, and WEBP base64 images are accepted.');
  }
  const claimedMime = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error(`Image size must be between 1 byte and ${Math.round(MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024))} MB.`);
  }
  const detectedMime = detectImageMime(buffer);
  if (!detectedMime || detectedMime !== claimedMime) {
    throw new Error('File content does not match its declared image format.');
  }
  return { buffer, claimedMime: detectedMime };
}
