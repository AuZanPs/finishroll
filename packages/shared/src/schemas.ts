import { z } from 'zod';


const rupiah = z.coerce.number().int().min(0).max(10_000_000);

export const eventModeSchema = z.enum(['sell', 'free']);
export const eventStatusSchema = z.enum(['draft', 'published', 'archived']);

const eventFields = {
  name: z.string().trim().min(3).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the YYYY-MM-DD format'),
  city: z.string().trim().min(2).max(80),
  mode: eventModeSchema,
  pricePerPhoto: rupiah,
  bundlePrice: rupiah,
  photographerSharePct: z.coerce.number().int().min(0).max(100),
};

export const createEventSchema = z.object({
  ...eventFields,
  mode: eventFields.mode.default('sell'),
  pricePerPhoto: eventFields.pricePerPhoto.default(25_000),
  bundlePrice: eventFields.bundlePrice.default(75_000),
  photographerSharePct: eventFields.photographerSharePct.default(70),
});
export type CreateEventInput = z.output<typeof createEventSchema>;

// No defaults here: a PATCH that only publishes must not reset the prices.
export const updateEventSchema = z
  .object({
    ...eventFields,
    status: eventStatusSchema,
    description: z.string().trim().max(600),
  })
  .partial();
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
});

export const updatePhotoSchema = z.object({
  bibs: z.array(z.string().max(12)).max(40).optional(),
  hidden: z.boolean().optional(),
});
export type UpdatePhotoInput = z.infer<typeof updatePhotoSchema>;

export const createOrderSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Enter a valid email address'),
    bib: z.string().trim().min(1).max(12),
    bundle: z.boolean().default(false),
    photoIds: z.array(z.string().min(1).max(40)).max(200).default([]),
  })
  .refine((v) => v.bundle || v.photoIds.length > 0, {
    message: 'Choose at least one photo, or all your photos',
    path: ['photoIds'],
  });
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const removalRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  reason: z.string().trim().min(3).max(500),
});
export type RemovalRequestInput = z.infer<typeof removalRequestSchema>;
