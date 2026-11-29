/**
 * Reads bib numbers off a photo with a Workers AI vision model. Runs from
 * the queue, one message per uploaded photo, on the 1600px preview (big
 * enough to read a bib, far cheaper to send than the original).
 *
 * At about 1,500 image tokens in and 30 out, Llama 3.2 11B Vision costs
 * roughly $0.0001 a photo: a 10,000-photo race is about a dollar.
 *
 * Llama 3.2 needs Meta's license accepted once per Cloudflare account
 * (README, "Bib reading"). Set BIB_MODEL to another vision model to skip it.
 */
import { and, eq } from 'drizzle-orm';
import { extractBibsFromModel } from '@finishroll/shared';
import { createDb, schema } from '../db';
import type { BibJob, Env } from '../env';

const DEFAULT_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';

const PROMPT = [
  'This is a photo from a running race.',
  'List every race bib number you can read clearly on the runners in the photo.',
  'Only include numbers printed on bibs pinned to clothing, not times, signs, banners or shirt prints.',
  'Answer with JSON only, like {"bibs":["1024","389"]}. If you cannot read any bib, answer {"bibs":[]}.',
].join(' ');

export async function readBibs(env: Env, image: ArrayBuffer): Promise<string[]> {
  if (!env.AI) throw new Error('ai_unbound');
  const model = (env.BIB_MODEL || DEFAULT_MODEL) as Parameters<Ai['run']>[0];
  const result = (await env.AI.run(model, {
    messages: [{ role: 'user', content: PROMPT }],
    image: [...new Uint8Array(image)],
    max_tokens: 120,
    temperature: 0,
  } as never)) as { response?: unknown };
  const text = typeof result?.response === 'string' ? result.response : JSON.stringify(result ?? '');
  return extractBibsFromModel(text);
}

/** Queue consumer. A failed read retries (max_retries), then the photo is marked failed. */
export async function handleBibBatch(batch: MessageBatch<BibJob>, env: Env): Promise<void> {
  const db = createDb(env.DB);
  for (const msg of batch.messages) {
    const { photoId } = msg.body;
    const photo = await db.query.photos.findFirst({ where: eq(schema.photos.id, photoId) });
    // Deleted, or tagged by hand while it waited: nothing to do.
    if (!photo || photo.bibStatus === 'manual') {
      msg.ack();
      continue;
    }
    try {
      const obj = await env.PHOTOS.get(photo.previewKey);
      if (!obj) throw new Error('preview_missing');
      const bibs = await readBibs(env, await obj.arrayBuffer());
      await db.batch([
        db
          .delete(schema.photoBibs)
          .where(and(eq(schema.photoBibs.photoId, photoId), eq(schema.photoBibs.source, 'ai'))),
        ...bibs.map((bib) =>
          db
            .insert(schema.photoBibs)
            .values({ photoId, eventId: photo.eventId, bib, source: 'ai' })
            .onConflictDoNothing(),
        ),
        db.update(schema.photos).set({ bibStatus: 'done' }).where(eq(schema.photos.id, photoId)),
      ]);
      msg.ack();
    } catch (err) {
      console.error('bib_read_failed', photoId, String(err));
      if (msg.attempts >= 3 || String(err).includes('ai_unbound')) {
        await db.update(schema.photos).set({ bibStatus: 'failed' }).where(eq(schema.photos.id, photoId));
        msg.ack();
      } else {
        msg.retry({ delaySeconds: 30 * msg.attempts });
      }
    }
  }
}
