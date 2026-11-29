import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { parseBibList, type StudioEventDetail } from '@finishroll/shared';
import { Button } from '@/components/Button';
import { TextField } from '@/components/Field';
import { AlertIcon, CheckCircleIcon, InfoIcon, OfflineIcon, UploadIcon } from '@/components/icons';
import { LoadingMark } from '@/components/States';
import { ApiError, api, errorMessage } from '@/lib/api';
import { formatCount, plural } from '@/lib/format';
import { useOnline } from '@/lib/hooks';
import { checkFile, preparePhoto } from '@/lib/photo-prep';
import { uploadPhoto } from '@/lib/upload';
import { eventKey, photosKey, type WorkspaceTab } from './common';

const CONCURRENCY = 3;
/** An upload still under 90% after this long reads as a slow connection. */
const SLOW_MS = 30_000;

type Status = 'queued' | 'preparing' | 'uploading' | 'done' | 'error' | 'skipped';

type Item = {
  id: string;
  file: File;
  bibs: string;
  status: Status;
  progress: number;
  message: string | null;
  /** The request never reached the server; retried on reconnect. */
  network: boolean;
  startedAt: number | null;
};

let seq = 0;
const nextId = () => `u${Date.now().toString(36)}${(seq += 1)}`;

export function UploadTab({ event, onGo }: { event: StudioEventDetail; onGo: (tab: WorkspaceTab) => void }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const [items, setItems] = useState<Item[]>([]);
  const [bibsInput, setBibsInput] = useState('');
  const [over, setOver] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement>(null);
  const started = useRef(new Set<string>());
  const aborts = useRef(new Map<string, () => void>());
  const archived = event.status === 'archived';

  const patch = useCallback((id: string, changes: Partial<Item>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...changes } : it)));
  }, []);

  // Progress events arrive many times a second per file; fold them into one
  // state update per frame so a long queue never re-renders on every event.
  const pendingProgress = useRef(new Map<string, number>());
  const frame = useRef<number | null>(null);
  const reportProgress = useCallback((id: string, fraction: number) => {
    pendingProgress.current.set(id, fraction);
    if (frame.current !== null) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      const updates = pendingProgress.current;
      pendingProgress.current = new Map();
      setItems((prev) =>
        prev.map((it) => {
          const p = updates.get(it.id);
          return p === undefined || it.status !== 'uploading' ? it : { ...it, progress: p };
        }),
      );
    });
  }, []);

  const run = useCallback(
    async (item: Item) => {
      try {
        patch(item.id, { status: 'preparing', progress: 0, message: null, network: false });
        const prepared = await preparePhoto(item.file);
        patch(item.id, { status: 'uploading', startedAt: Date.now() });
        const job = uploadPhoto(api.studio.uploadUrl(event.id), item.file, prepared, item.bibs, (fraction) =>
          reportProgress(item.id, fraction),
        );
        aborts.current.set(item.id, job.abort);
        await job.promise;
        patch(item.id, { status: 'done', progress: 1 });
      } catch (error) {
        const network = error instanceof ApiError && error.status === 0 && error.code === 'network';
        patch(item.id, { status: 'error', message: errorMessage(error), network });
      } finally {
        pendingProgress.current.delete(item.id);
        aborts.current.delete(item.id);
        started.current.delete(item.id);
      }
    },
    [event.id, patch, reportProgress],
  );

  // The scheduler: keep up to three photos in flight, and none while offline.
  useEffect(() => {
    if (!online) return;
    let free = CONCURRENCY - started.current.size;
    for (const item of items) {
      if (free <= 0) break;
      if (item.status !== 'queued' || started.current.has(item.id)) continue;
      started.current.add(item.id);
      free -= 1;
      void run(item);
    }
  }, [items, run, online]);

  // Back online: photos that failed only for the connection go again.
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) {
      setItems((prev) =>
        prev.map((it) => (it.status === 'error' && it.network ? { ...it, status: 'queued', progress: 0, message: null } : it)),
      );
    }
    wasOnline.current = online;
  }, [online]);

  const busy = items.some((it) => it.status === 'queued' || it.status === 'preparing' || it.status === 'uploading');
  const doneCount = items.filter((it) => it.status === 'done').length;

  // A clock for the slow-connection notice, only while something uploads.
  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(id);
  }, [busy]);

  // When a batch settles, refresh the photo grid and the counts.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy && doneCount > 0) {
      void queryClient.invalidateQueries({ queryKey: photosKey(event.id) });
      void queryClient.invalidateQueries({ queryKey: eventKey(event.id) });
      void queryClient.invalidateQueries({ queryKey: ['studio', 'events'] });
    }
    wasBusy.current = busy;
  }, [busy, doneCount, event.id, queryClient]);

  useEffect(() => {
    if (!busy) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [busy]);

  useEffect(() => {
    const map = aborts.current;
    return () => {
      map.forEach((abort) => abort());
      if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    };
  }, []);

  function add(files: FileList | File[]) {
    const bibs = parseBibList(bibsInput).join(',');
    const next: Item[] = [];
    for (const file of Array.from(files)) {
      const check = checkFile(file);
      next.push({
        id: nextId(),
        file,
        bibs,
        status: check.ok ? 'queued' : 'skipped',
        progress: 0,
        message: check.ok ? null : check.reason,
        network: false,
        startedAt: null,
      });
    }
    if (next.length) setItems((prev) => [...prev, ...next]);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setOver(false);
    if (archived) return;
    if (e.dataTransfer.files.length) add(e.dataTransfer.files);
  }

  const retry = (id: string) => patch(id, { status: 'queued', progress: 0, message: null });
  const retryAll = () =>
    setItems((prev) =>
      prev.map((it) => (it.status === 'error' ? { ...it, status: 'queued', progress: 0, message: null } : it)),
    );
  const clearFinished = () => setItems((prev) => prev.filter((it) => it.status !== 'done' && it.status !== 'skipped'));

  const countable = items.filter((it) => it.status !== 'skipped');
  const errors = items.filter((it) => it.status === 'error').length;
  const skipped = items.filter((it) => it.status === 'skipped').length;
  const overall =
    countable.length === 0
      ? 0
      : countable.reduce((sum, it) => sum + (it.status === 'done' ? 1 : it.status === 'uploading' ? it.progress : 0), 0) /
        countable.length;
  const percent = Math.round(overall * 100);
  const slow =
    online &&
    items.some((it) => it.status === 'uploading' && it.startedAt !== null && now - it.startedAt > SLOW_MS && it.progress < 0.9);
  const parsedBibs = parseBibList(bibsInput);

  return (
    <div className="flex flex-col gap-6">
      {archived ? (
        <p className="note">
          <InfoIcon size={18} />
          <span>This event is archived. Turn it back on in Settings to upload photos.</span>
        </p>
      ) : null}

      <div
        className="dropzone"
        data-over={over ? 'true' : undefined}
        onDragOver={(e) => {
          e.preventDefault();
          if (!archived) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <UploadIcon size={30} />
        <p className="dropzone__title">Drop JPEG photos here</p>
        <p className="max-w-[48ch] text-sm text-muted-foreground">
          Hundreds at once is fine, up to 25 MB each. Watermarked previews are made in your browser, then three
          photos upload at a time.
        </p>
        <Button variant="primary" className="mt-2" onClick={() => inputRef.current?.click()} disabled={archived}>
          Choose photos
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,.jpg,.jpeg"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <TextField
        label="Bib numbers"
        aside="Optional"
        mono
        inputMode="text"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        value={bibsInput}
        onChange={(e) => setBibsInput(e.target.value)}
        placeholder="e.g. 1024, 1025"
        hint={
          parsedBibs.length
            ? `The next photos you add get bib ${parsedBibs.map((b) => `#${b}`).join(', ')}. Leave empty to read bibs automatically.`
            : 'Leave empty and Finishroll reads the bib numbers from each photo. Fill it in when every photo you add next shows the same runners.'
        }
      />

      {items.length > 0 ? (
        <section aria-labelledby="queue-heading">
          <div className="upload-summary">
            <div>
              <h2 id="queue-heading" className="section-title">
                {busy ? (online ? 'Uploading…' : 'Paused') : errors ? 'Upload finished with problems' : 'Upload finished'}
              </h2>
              <p className="text-sm text-muted-foreground" aria-live="polite" aria-atomic="true">
                {formatCount(doneCount)} of {formatCount(countable.length)} done
                {errors ? ` · ${formatCount(errors)} failed` : ''}
                {skipped ? ` · ${formatCount(skipped)} skipped` : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {errors ? (
                <Button variant="outline" size="sm" onClick={retryAll} disabled={!online}>
                  Retry failed
                </Button>
              ) : null}
              {!busy && doneCount > 0 ? (
                <Button variant="primary" size="sm" onClick={() => onGo('photos')}>
                  View photos
                </Button>
              ) : null}
              {!busy ? (
                <Button variant="ghost" size="sm" onClick={clearFinished}>
                  Clear list
                </Button>
              ) : null}
            </div>
          </div>
          <div
            className="upload-bar"
            role="progressbar"
            aria-label="Upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${percent}%`}
          >
            <div className="upload-bar__fill" style={{ width: `${percent}%` }} />
          </div>

          {!online ? (
            <p className="note note--warning mt-4" role="status">
              <OfflineIcon size={18} />
              <span>
                <strong>You're offline.</strong> Uploads are paused and pick up again on their own when the
                connection is back. Keep this tab open.
              </span>
            </p>
          ) : slow ? (
            <p className="note mt-4" role="status">
              <InfoIcon size={18} />
              <span>
                <strong>The connection looks slow.</strong> Uploads are still going. Keep this tab open; you can
                use other tabs of this event in the meantime.
              </span>
            </p>
          ) : null}
          {!busy && errors > 0 ? (
            <p className="note note--error mt-4" role="alert">
              <AlertIcon size={18} />
              <span>
                {plural(errors, 'photo')} didn't upload. The {plural(doneCount, 'photo')} that finished are saved.
                Retry the failed ones, or remove them from the list by clearing it.
              </span>
            </p>
          ) : null}

          <ul className="upload-list">
            {items.map((item) => (
              <li key={item.id} className="upload-item">
                <span className="upload-item__name" title={item.file.name}>
                  {item.file.name}
                </span>
                <span className="flex items-center gap-2">
                  <ItemStatus item={item} />
                  {item.status === 'error' ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => retry(item.id)}
                      disabled={!online}
                      aria-label={`Retry ${item.file.name}`}
                    >
                      Retry
                    </Button>
                  ) : null}
                </span>
                {item.status === 'uploading' ? (
                  <div className="upload-bar" aria-hidden="true">
                    <div className="upload-bar__fill" style={{ width: `${Math.round(item.progress * 100)}%` }} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function ItemStatus({ item }: { item: Item }) {
  switch (item.status) {
    case 'queued':
      return <span className="upload-item__status">Waiting</span>;
    case 'preparing':
      return (
        <span className="upload-item__status">
          <LoadingMark size={12} />
          Making preview
        </span>
      );
    case 'uploading':
      return (
        <span className="upload-item__status">
          <LoadingMark size={12} />
          {Math.round(item.progress * 100)}%
        </span>
      );
    case 'done':
      return (
        <span className="upload-item__status upload-item__status--done">
          <CheckCircleIcon size={16} />
          Done
        </span>
      );
    case 'error':
      return (
        <span className="upload-item__status upload-item__status--error" title={item.message ?? undefined}>
          <AlertIcon size={16} />
          {item.network ? 'Connection lost' : (item.message ?? 'Failed')}
        </span>
      );
    case 'skipped':
      return <span className="upload-item__status">{item.message ?? 'Skipped'}</span>;
  }
}
