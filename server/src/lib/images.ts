import sharp from 'sharp';
import { fileTypeFromBuffer } from 'file-type';
import { ApiError } from './errors.js';

export interface ProcessedImage {
  full: Buffer;
  thumb?: Buffer;
  contentType: string;
}

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Verify buffer is real JPEG/PNG/WebP by byte inspection
 */
export async function validateImageBytes(buffer: Buffer): Promise<string> {
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ALLOWED_MIME_TYPES.has(detected.mime)) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only JPEG, PNG and WebP images are allowed.');
  }
  return detected.mime;
}

/**
 * Process listing photo:
 * - Strips EXIF/GPS metadata
 * - Re-encodes to WebP (quality 85)
 * - Restricts long edge <= 1600 px
 * - Generates 400 px thumbnail
 */
export async function processListingImage(buffer: Buffer): Promise<{ full: Buffer; thumb: Buffer }> {
  await validateImageBytes(buffer);

  const full = await sharp(buffer)
    .rotate() // auto-orient based on EXIF before stripping
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer();

  const thumb = await sharp(buffer)
    .rotate()
    .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  return { full, thumb };
}

/**
 * Process avatar:
 * - Square crop 512x512
 * - Re-encode to WebP
 */
export async function processAvatarImage(buffer: Buffer): Promise<Buffer> {
  await validateImageBytes(buffer);

  return await sharp(buffer)
    .rotate()
    .resize(512, 512, { fit: 'cover' })
    .webp({ quality: 85 })
    .toBuffer();
}

/**
 * Process club cover:
 * - Landscape 1600x900
 * - Re-encode to WebP
 */
export async function processClubCoverImage(buffer: Buffer): Promise<Buffer> {
  await validateImageBytes(buffer);

  return await sharp(buffer)
    .rotate()
    .resize(1600, 900, { fit: 'cover' })
    .webp({ quality: 85 })
    .toBuffer();
}
