# Finishroll

Race photos, found by bib number. Runners at small races, fun runs and run
clubs type the number on their bib, see every photo they are in, and buy
them with QRIS, GoPay, ShopeePay or a virtual account. Photographers and
organizers upload, and each sale is split between them automatically.

No face scanning. A bib is something a runner chose to wear at a public
event; a face is biometric data under UU PDP (Law 27 of 2022), which needs
explicit consent. Finishroll matches photos by the number alone, and any runner
can ask for a photo of them to be taken down.

## What it does

**Runners** (no account)

- Find an event, type a bib, see watermarked previews.
- Buy single photos, or "All my photos": every photo with their bib,
  including ones tagged after they paid.
- Pay through Midtrans Snap. The order link (`/o/:token`) is their receipt and
  their download page, and it is mailed to them.
- On a free event (the organizer paid up front), download the originals
  directly.
- Ask for a photo to be removed.

**Organizers and photographers** (the studio)

- Create an event: date, city, price per photo, bundle price, the
  photographers' share, and sell or free mode.
- Add photographers by email, before or after they sign up.
- Upload in bulk. The browser makes the 1600px preview and 480px thumbnail
  and draws the watermark, so the Worker never decodes an image.
- Bib numbers are read off each preview by a Workers AI vision model, from a
  queue. Photographers can type bibs at upload, fix them, re-read, or hide.
- Sales, a per-photographer earnings split, and a payout CSV.
- Removal requests: hide the photo or keep it.

## Pricing

| Plan             | Price                | Platform fee | For                                  |
| ---------------- | -------------------- | ------------ | ------------------------------------ |
| Sell photos      | Rp 0                 | 10% per sale | Small races and freelance shooters   |
| Run club         | Rp 149.000 / month   | 5% per sale  | Run clubs with weekly sessions       |
| Free for runners | Rp 1.500 / runner    | none         | Sponsored events, free for runners   |

Defaults a runner sees: Rp 25.000 a photo, Rp 75.000 for every photo of
their bib. Organizers set both per event. The plans live in
`packages/shared/src/plans.ts`; `PLATFORM_FEE_PCT` sets the fee new events
are created with.

How a Rp 75.000 bundle splits by default (`splitRevenue` in
`packages/shared/src/money.ts`): Rp 7.500 to Finishroll (10%), then 70% of the
rest to the photographers by photo count, and the remainder to the
organizer. Every share rounds down and the organizer takes the remainder, so
the ledger always adds up to what was paid.

## Stack

| Part      | What                                                                 |
| --------- | -------------------------------------------------------------------- |
| API       | Hono on Cloudflare Workers, Drizzle ORM on D1                        |
| Auth      | Better Auth, email and password                                      |
| Photos    | R2 (originals private, watermarked previews public)                  |
| Bibs      | Cloudflare Queues + Workers AI (`@cf/meta/llama-3.2-11b-vision-instruct`) |
| Payments  | Midtrans Snap (QRIS, e-wallets, VA, cards); status re-checked on every notification |
| Mail      | Cloudflare Email Service binding (order links)                       |
| Web       | Astro (static) + React 19 SPA, React Router, TanStack Query, Tailwind 4, Hugeicons |

One Worker serves both the API and the built web app, as Bukulist does.

```
apps/api        Worker: routes, D1 schema and migrations, queue consumer
apps/web        Astro + React app
packages/shared Types, Zod schemas, pricing and the revenue split
docs/API.md     Every endpoint and the upload format
```

## Run it locally

Needs Node 22+ and pnpm 10+.

```sh
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
pnpm db:migrate
pnpm dev
```

Open http://localhost:5173. The web app proxies `/api` and `/media` to the
Worker on port 8787, and `wrangler dev` keeps local D1, R2 and Queue state
under `apps/api/.wrangler/`, so no Cloudflare account is needed.

Locally:

- **Payments.** A checkout stays open for 60 minutes; a second tap on Pay
  reuses it, and a cron run every 30 minutes settles checkouts that expired
  (asking Midtrans one last time first). With `MIDTRANS_SERVER_KEY` empty and `ALLOW_DEV_PAYMENTS=true`,
  checkout goes to `/api/dev/pay/:token`, which marks the order paid. Put a
  Midtrans **sandbox** server key in `.dev.vars` to use the real Snap page
  (sandbox notifications cannot reach localhost; the order page asks Midtrans
  for the status itself while it waits).
- **Bib reading.** Workers AI needs a Cloudflare login, so it is bound in
  production only. Locally, a photo uploaded without bibs is marked "failed"
  after its queue run; type bibs at upload or in the Photos tab.
- **Mail.** Order links are logged to the console until `EMAIL_FROM` is set.

### Checks

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm -F @finishroll/api smoke   # end-to-end, against a running `pnpm dev:api`
```

`smoke` walks the whole product against the local Worker: an organizer
signs up, adds a photographer, both upload, the event is published, a
runner finds their photos by bib, buys the bundle, pays and downloads, and
the ledger, access rules, removals and forged webhooks are checked.
`pnpm -F @finishroll/api seed` does the same and leaves the demo event published.

## Deploy

Nothing here is created for you. When you are ready:

1. **Cloudflare resources** (Workers Paid plan, for Queues and Workers AI):

   ```sh
   cd apps/api
   npx wrangler d1 create finishroll
   npx wrangler r2 bucket create finishroll-photos
   npx wrangler queues create finishroll-bib
   npx wrangler queues create finishroll-bib-dlq
   ```

   Put the D1 id and your domain into `[env.production]` in
   `apps/api/wrangler.toml`. Replace the rate-limit `namespace_id`s if they
   clash with another Worker on the account.

2. **Migrations:** `npx wrangler d1 migrations apply finishroll --remote --env production`

3. **Secrets:**

   ```sh
   npx wrangler secret put BETTER_AUTH_SECRET --env production   # openssl rand -hex 32
   npx wrangler secret put BETTER_AUTH_URL --env production      # https://your-domain
   npx wrangler secret put MIDTRANS_SERVER_KEY --env production  # production key
   npx wrangler secret put EMAIL_FROM --env production           # optional
   ```

   Never set `ALLOW_DEV_PAYMENTS` in production. `MIDTRANS_IS_PRODUCTION` is
   pinned to `true` in `[env.production.vars]`; use a sandbox key on a
   preview environment with it set to `false`.

4. **Bib model licence.** Llama 3.2 Vision needs Meta's licence accepted once
   per Cloudflare account. Read the licence and acceptable use policy on the
   model's Workers AI page, then send it one request with the prompt `agree`.
   To skip this, set `BIB_MODEL` to another Workers AI vision model.

5. **Midtrans:** set the payment notification URL to
   `https://your-domain/api/payments/midtrans/notify`.

6. **Deploy:** `pnpm -F @finishroll/api deploy` (builds the web app, then the Worker).

## Costs to expect

- Bib reading: about 1,500 image tokens in and 30 out per photo, roughly
  $0.0001 a photo on Llama 3.2 11B Vision, so about $1 for a 10,000-photo
  race (Workers AI price list, November 2026).
- R2: a 10,000-photo race at about 6 MB per original is about 60 GB, roughly
  $0.90 a month stored, with no egress fees.
- Midtrans: QRIS and e-wallet fees come off each sale, per your merchant
  agreement.

## Privacy

- Matching is by bib only. No face is detected, stored or compared.
- Runners need only an email address, to receive their order link.
- Originals are never public: they stream from R2 for a paid order, a free
  event, or a member of the event's studio.
- Any visitor can request removal of a photo; the organizer hides it.
- Organizers should tell runners at registration that the event is
  photographed and sold on Finishroll, and link the privacy page.

## Licence

Proprietary. All rights reserved.
