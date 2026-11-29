# Finishroll API

Hono on one Cloudflare Worker. Every JSON shape named here is a type in
`packages/shared/src/types.ts`; request bodies are the Zod schemas in
`packages/shared/src/schemas.ts`. Errors are `{ error, message? }` with a
4xx or 5xx status.

In development the web app (Astro, port 5173) proxies `/api` and `/media` to
the Worker (port 8787), so cookies are same-origin. In production the Worker
serves the built web app as static assets.

## Auth (Better Auth, email and password)

| Method | Path                       | Notes                                   |
| ------ | -------------------------- | --------------------------------------- |
| POST   | `/api/auth/sign-up/email`  | `{ name, email, password }`             |
| POST   | `/api/auth/sign-in/email`  | `{ email, password }`                   |
| POST   | `/api/auth/sign-out`       |                                         |
| GET    | `/api/auth/get-session`    | Better Auth session                     |
| GET    | `/api/me`                  | `Me`, 401 when signed out               |

The web app uses `createAuthClient` from `better-auth/react` with
`baseURL: window.location.origin`.

## Public (runners)

| Method | Path                                   | Returns            |
| ------ | -------------------------------------- | ------------------ |
| GET    | `/api/events?q=`                       | `PublicEvent[]` (published only, newest first) |
| GET    | `/api/events/:slug`                    | `PublicEvent`      |
| GET    | `/api/events/:slug/search?bib=1024`    | `BibSearchResult`  |
| POST   | `/api/events/:slug/orders`             | `CheckoutResponse`, body `CreateOrderInput` |
| GET    | `/api/orders/:token`                   | `OrderView`        |
| POST   | `/api/photos/:photoId/removal`         | `{ ok: true }`, body `RemovalRequestInput` |

Checkout: send the runner to `redirectUrl`. For a paid order that is the
Midtrans Snap page (sandbox unless `MIDTRANS_IS_PRODUCTION=true`), which
returns to `/o/:token`. With no Midtrans key and `ALLOW_DEV_PAYMENTS=true`,
`redirectUrl` is `/api/dev/pay/:token`, which marks the order paid and
redirects to `/o/:token`. A free event returns `/o/:token` directly.

The order page polls `GET /api/orders/:token` until `status` is `paid`.

## Media

| Path                          | What                                                    |
| ----------------------------- | ------------------------------------------------------- |
| `/media/p/:photoId/thumb`     | 480px watermarked thumbnail (public, published events)  |
| `/media/p/:photoId/preview`   | 1600px watermarked preview                              |
| `/media/o/:token/:photoId`    | Original, only for a paid order that covers the photo   |
| `/media/free/:photoId`        | Original, only on a free (`mode: free`) event           |
| `/media/studio/:photoId/:size`| Any size for a signed-in member of the photo's event    |

## Studio (signed in)

| Method | Path                                         | Returns / body |
| ------ | -------------------------------------------- | -------------- |
| GET    | `/api/studio/events`                         | `StudioEventSummary[]` |
| POST   | `/api/studio/events`                         | `StudioEventDetail`, body `CreateEventInput` |
| GET    | `/api/studio/events/:id`                     | `StudioEventDetail` |
| PATCH  | `/api/studio/events/:id`                     | `StudioEventDetail`, body `UpdateEventInput` (owner) |
| POST   | `/api/studio/events/:id/members`             | `StudioEventDetail`, body `{ email }` (owner) |
| DELETE | `/api/studio/events/:id/members/:email`      | `StudioEventDetail` (owner) |
| GET    | `/api/studio/events/:id/photos?filter=all\|untagged\|hidden&bib=&cursor=` | `StudioPhotoPage` |
| POST   | `/api/studio/events/:id/photos`              | `StudioPhoto`, multipart (below) |
| PATCH  | `/api/studio/photos/:photoId`                | `StudioPhoto`, body `UpdatePhotoInput` |
| POST   | `/api/studio/photos/:photoId/reread`         | `StudioPhoto` (queues the bib read again) |
| DELETE | `/api/studio/photos/:photoId`                | `{ ok: true }` (owner, or the photographer who uploaded it) |
| GET    | `/api/studio/events/:id/sales`               | `StudioSales` (owner) |
| GET    | `/api/studio/events/:id/payouts.csv`         | CSV (owner) |
| GET    | `/api/studio/events/:id/removals`            | `RemovalRequestView[]` (owner) |
| POST   | `/api/studio/removals/:id`                   | `{ ok: true }`, body `{ action: 'remove' \| 'keep' }` (owner) |

### Upload (multipart/form-data)

The browser does the image work, so the Worker never decodes a photo:

| Field      | Value |
| ---------- | ----- |
| `original` | the camera file, JPEG, up to 25 MB |
| `preview`  | JPEG, long edge 1600px, watermark drawn on |
| `thumb`    | JPEG, long edge 480px, watermark drawn on |
| `width`    | original width in px |
| `height`   | original height in px |
| `bibs`     | optional, comma separated, typed by the photographer |

When `bibs` is empty, the photo is queued and a vision model reads the bib
numbers off the preview (`bibStatus: 'pending'` until it does).
