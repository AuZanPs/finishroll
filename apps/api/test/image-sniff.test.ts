import { describe, expect, it } from 'vitest';
import { sniffImage } from '../src/lib/image-sniff';

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => [...s].map((ch) => ch.charCodeAt(0));

describe('sniffImage', () => {
  it('recognises JPEG, PNG and WebP by their first bytes', () => {
    expect(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImage(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffImage(bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP')))).toBe('image/webp');
  });
  it('rejects anything else, whatever it is called', () => {
    expect(sniffImage(bytes(...ascii('<svg ')))).toBeNull();
    expect(sniffImage(bytes(...ascii('%PDF-1.7')))).toBeNull();
    expect(sniffImage(bytes())).toBeNull();
  });
});
