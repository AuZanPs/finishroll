/**
 * Finishroll — Drizzle schema for D1 (SQLite).
 *
 * Instants are integer milliseconds (Drizzle reads them back as Date).
 * Money is whole rupiah. The four Better Auth tables are at the bottom.
 */
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const ts = (name: string) => integer(name, { mode: 'timestamp_ms' });
const NOW_MS = sql`(CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))`;

// ─── events ───────────────────────────────────────────────────────────────
// `mode` sell: runners pay per photo or for the bundle. free: everyone
// downloads the original (the organizer paid for the event up front).
export const events = sqliteTable(
  'events',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    date: text('date').notNull(),
    city: text('city').notNull(),
    description: text('description'),
    mode: text('mode', { enum: ['sell', 'free'] }).notNull().default('sell'),
    status: text('status', { enum: ['draft', 'published', 'archived'] })
      .notNull()
      .default('draft'),
    pricePerPhoto: integer('price_per_photo').notNull().default(25000),
    bundlePrice: integer('bundle_price').notNull().default(75000),
    photographerSharePct: integer('photographer_share_pct').notNull().default(70),
    platformFeePct: integer('platform_fee_pct').notNull().default(10),
    coverPhotoId: text('cover_photo_id'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [
    uniqueIndex('events_slug_uq').on(t.slug),
    index('events_owner_idx').on(t.ownerId),
    index('events_status_date_idx').on(t.status, t.date),
  ],
);

// ─── event_members ────────────────────────────────────────────────────────
// Keyed by email so an organizer can add a photographer before they sign up;
// `userId` fills in on their first visit to the studio.
export const eventMembers = sqliteTable(
  'event_members',
  {
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    role: text('role', { enum: ['owner', 'photographer'] }).notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.email] }),
    index('event_members_user_idx').on(t.userId),
    index('event_members_email_idx').on(t.email),
  ],
);

// ─── photos ───────────────────────────────────────────────────────────────
export const photos = sqliteTable(
  'photos',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    photographerId: text('photographer_id').references(() => users.id, { onDelete: 'set null' }),
    originalKey: text('original_key').notNull(),
    previewKey: text('preview_key').notNull(),
    thumbKey: text('thumb_key').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    bytes: integer('bytes').notNull(),
    bibStatus: text('bib_status', { enum: ['pending', 'done', 'failed', 'manual'] })
      .notNull()
      .default('pending'),
    hidden: integer('hidden', { mode: 'boolean' }).notNull().default(false),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [
    index('photos_event_created_idx').on(t.eventId, t.createdAt),
    index('photos_event_status_idx').on(t.eventId, t.bibStatus),
  ],
);

// ─── photo_bibs ───────────────────────────────────────────────────────────
// The search index: one row per bib seen in a photo. `eventId` is copied in
// so a runner's search is a single index lookup.
export const photoBibs = sqliteTable(
  'photo_bibs',
  {
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    eventId: text('event_id').notNull(),
    bib: text('bib').notNull(),
    source: text('source', { enum: ['ai', 'manual'] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.photoId, t.bib] }), index('photo_bibs_lookup_idx').on(t.eventId, t.bib)],
);

// ─── orders ───────────────────────────────────────────────────────────────
// A runner needs no account: `token` is the secret in their order link.
// A bundle covers every photo with their bib, including ones tagged later.
export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull(),
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    bib: text('bib').notNull(),
    kind: text('kind', { enum: ['photos', 'bundle', 'free'] }).notNull(),
    amount: integer('amount').notNull(),
    status: text('status', { enum: ['pending', 'paid', 'expired', 'failed'] })
      .notNull()
      .default('pending'),
    provider: text('provider', { enum: ['midtrans', 'dev', 'none'] }).notNull(),
    providerRef: text('provider_ref'),
    /** Midtrans Snap page, kept so a runner who taps Pay twice reuses one checkout. */
    checkoutUrl: text('checkout_url'),
    /** Items of a per-photo order, sorted and joined, to spot the same order twice. */
    fingerprint: text('fingerprint'),
    expiresAt: ts('expires_at'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    paidAt: ts('paid_at'),
  },
  (t) => [
    uniqueIndex('orders_token_uq').on(t.token),
    index('orders_event_idx').on(t.eventId, t.createdAt),
    index('orders_status_created_idx').on(t.status, t.createdAt),
    index('orders_reuse_idx').on(t.eventId, t.email, t.status),
  ],
);

export const orderItems = sqliteTable(
  'order_items',
  {
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    unitPrice: integer('unit_price').notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.photoId] })],
);

// ─── ledger ───────────────────────────────────────────────────────────────
// Written once, when an order turns paid. Lines of one order add up to its
// amount (packages/shared splitRevenue). Payouts are read from here.
export const ledger = sqliteTable(
  'ledger',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    eventId: text('event_id').notNull(),
    party: text('party', { enum: ['platform', 'organizer', 'photographer'] }).notNull(),
    userId: text('user_id'),
    amount: integer('amount').notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [
    index('ledger_event_idx').on(t.eventId),
    uniqueIndex('ledger_order_party_uq').on(t.orderId, t.party, t.userId),
  ],
);

// ─── removal_requests ─────────────────────────────────────────────────────
export const removalRequests = sqliteTable(
  'removal_requests',
  {
    id: text('id').primaryKey(),
    photoId: text('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    eventId: text('event_id').notNull(),
    email: text('email').notNull(),
    reason: text('reason').notNull(),
    status: text('status', { enum: ['open', 'removed', 'kept'] }).notNull().default('open'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
  },
  (t) => [index('removal_requests_event_idx').on(t.eventId, t.status)],
);

// ─── Better Auth ──────────────────────────────────────────────────────────
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: ts('created_at').notNull().default(NOW_MS),
  updatedAt: ts('updated_at').notNull().default(NOW_MS),
});

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    expiresAt: ts('expires_at').notNull(),
    token: text('token').unique().notNull(),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export const accounts = sqliteTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: ts('access_token_expires_at'),
    refreshTokenExpiresAt: ts('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: ts('created_at').notNull().default(NOW_MS),
    updatedAt: ts('updated_at').notNull().default(NOW_MS),
  },
  (t) => [index('accounts_user_idx').on(t.userId)],
);

export const verifications = sqliteTable(
  'verifications',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: ts('expires_at').notNull(),
    createdAt: ts('created_at').default(NOW_MS),
    updatedAt: ts('updated_at').default(NOW_MS),
  },
  (t) => [index('verifications_identifier_idx').on(t.identifier)],
);

export type EventRow = typeof events.$inferSelect;
export type PhotoRow = typeof photos.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;
