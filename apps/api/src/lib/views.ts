/** Rows to the JSON types in @finishroll/shared. */
import type { PublicEvent, StudioPhoto } from '@finishroll/shared';
import type { EventRow, PhotoRow } from '../db/schema';
import { publicThumb, studioUrl } from './media';

export function publicEvent(e: EventRow, photoCount: number, coverPhotoId: string | null): PublicEvent {
  return {
    id: e.id,
    slug: e.slug,
    name: e.name,
    date: e.date,
    city: e.city,
    mode: e.mode,
    description: e.description,
    pricePerPhoto: e.pricePerPhoto,
    bundlePrice: e.bundlePrice,
    photoCount,
    coverUrl: coverPhotoId ? publicThumb(coverPhotoId) : null,
  };
}

export function studioPhoto(p: PhotoRow, bibs: string[], photographer: string | null): StudioPhoto {
  return {
    id: p.id,
    thumbUrl: studioUrl(p.id, 'thumb'),
    previewUrl: studioUrl(p.id, 'preview'),
    width: p.width,
    height: p.height,
    bibs: [...bibs].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
    bibStatus: p.bibStatus,
    hidden: p.hidden,
    photographer,
    createdAt: p.createdAt.toISOString(),
  };
}
