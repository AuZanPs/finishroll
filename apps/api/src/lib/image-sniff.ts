/**
 * Trust the bytes, not the browser's `type`: an upload must start like the
 * image it claims to be. JPEG, PNG and WebP only (what browsers can decode
 * for the preview, and what runners can open).
 */
export type ImageKind = 'image/jpeg' | 'image/png' | 'image/webp';

export function sniffImage(head: Uint8Array): ImageKind | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (
    head.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => head[i] === b)
  ) {
    return 'image/png';
  }
  if (
    head.length >= 12 &&
    String.fromCharCode(...head.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...head.slice(8, 12)) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export async function sniffFile(file: Blob): Promise<ImageKind | null> {
  return sniffImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
}
