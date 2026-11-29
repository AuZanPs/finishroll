import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { normalizeBib, parseBibList, type StudioEventDetail, type StudioPhoto, type StudioPhotoPage } from '@finishroll/shared';
import { Button } from '@/components/Button';
import { BibInput } from '@/components/BibInput';
import { Dialog } from '@/components/Dialog';
import { TextField } from '@/components/Field';
import { DeleteIcon, HideIcon, ImageIcon, RefreshIcon, SearchIcon, ViewIcon2 } from '@/components/icons';
import { PhotoTile } from '@/components/PhotoTile';
import { Segmented } from '@/components/Segmented';
import { EmptyState, ErrorState, InlineError, PhotoGridSkeleton } from '@/components/States';
import { useToast } from '@/components/Toast';
import { api, type PhotoFilter } from '@/lib/api';
import { formatCount, formatDateTime } from '@/lib/format';
import { BibStatusBadge, eventKey, photosKey } from './common';

type PhotoPages = InfiniteData<StudioPhotoPage, string | null>;

export function PhotosTab({ event }: { event: StudioEventDetail }) {
  const [filter, setFilter] = useState<PhotoFilter>('all');
  const [bibInput, setBibInput] = useState('');
  const [bib, setBib] = useState('');
  const [editing, setEditing] = useState<StudioPhoto | null>(null);

  const photos = useInfiniteQuery({
    queryKey: [...photosKey(event.id), filter, bib],
    queryFn: ({ pageParam }) => api.studio.photos(event.id, { filter, bib: bib || undefined, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: (query) =>
      query.state.data?.pages.some((p) => p.photos.some((ph) => ph.bibStatus === 'pending')) ? 8_000 : false,
  });

  const list = photos.data?.pages.flatMap((p) => p.photos) ?? [];

  function applyBib(e: FormEvent) {
    e.preventDefault();
    setBib(bibInput.trim() ? (normalizeBib(bibInput) ?? bibInput.trim()) : '');
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="photo-tools">
        <Segmented<PhotoFilter>
          mode="toggle"
          label="Filter photos"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'untagged', label: 'No bib yet' },
            { value: 'hidden', label: 'Hidden' },
          ]}
        />
        <form className="photo-tools__bib" role="search" aria-label="Filter by bib number" onSubmit={applyBib}>
          <label htmlFor="photos-bib" className="sr-only">
            Filter by bib number
          </label>
          <BibInput
            id="photos-bib"
            wrapperClassName="bib-entry bib-entry--compact min-w-0 flex-1"
            className="input"
            placeholder="Filter by bib, e.g. 1024"
            value={bibInput}
            onChange={(value) => {
              setBibInput(value);
              if (!value) setBib('');
            }}
          />
          <Button type="submit" variant="secondary" size="icon" aria-label="Apply bib filter">
            <SearchIcon size={18} />
          </Button>
        </form>
      </div>

      <p className="sr-only" aria-live="polite">
        {photos.isSuccess && !photos.isFetching ? `${formatCount(list.length)} photos shown` : ''}
      </p>

      {photos.isPending ? (
        <PhotoGridSkeleton label="Loading photos" />
      ) : photos.isError ? (
        <ErrorState error={photos.error} onRetry={() => void photos.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<ImageIcon size={22} />}
          title={
            bib
              ? `No photos with bib #${bib}`
              : filter === 'untagged'
                ? 'Every photo has a bib'
                : filter === 'hidden'
                  ? 'No hidden photos'
                  : 'No photos yet'
          }
          body={
            bib
              ? 'Check the number, or look under "No bib yet" for photos that still need one.'
              : filter === 'all'
                ? 'Upload photos from the Upload tab. They show up here as soon as they finish.'
                : undefined
          }
        />
      ) : (
        <>
          <div className="photo-grid">
            {list.map((photo, index) => (
              <PhotoTile
                key={photo.id}
                src={photo.thumbUrl}
                width={photo.width}
                height={photo.height}
                alt={`Photo ${index + 1}${photo.bibs.length ? `, bib ${photo.bibs.join(', ')}` : ', no bib yet'}${photo.hidden ? ', hidden' : ''}`}
                label="Press to edit"
                dim={photo.hidden}
                onActivate={() => setEditing(photo)}
                overlay={
                  <span className="studio-photo__status">
                    <BibStatusBadge status={photo.bibStatus} />
                  </span>
                }
                bar={
                  <>
                    {photo.hidden ? <span className="badge badge--outline">Hidden</span> : null}
                    {photo.bibs.length ? (
                      photo.bibs.map((b) => (
                        <span key={b} className={`bib-chip${bib && b === bib ? ' bib-chip--match' : ''}`}>
                          #{b}
                        </span>
                      ))
                    ) : photo.bibStatus === 'pending' ? null : (
                      <span className="text-[13px] text-muted-foreground">No bib yet</span>
                    )}
                  </>
                }
              />
            ))}
          </div>
          {photos.hasNextPage ? (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => void photos.fetchNextPage()} pending={photos.isFetchingNextPage}>
                Load more
              </Button>
            </div>
          ) : null}
        </>
      )}

      {editing ? <PhotoEditor event={event} photo={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function PhotoEditor({
  event,
  photo,
  onClose,
}: {
  event: StudioEventDetail;
  photo: StudioPhoto;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [current, setCurrent] = useState(photo);
  const [bibs, setBibs] = useState(photo.bibs.join(', '));
  const [confirmDelete, setConfirmDelete] = useState(false);

  function replaceInCache(next: StudioPhoto | null) {
    queryClient.setQueriesData<PhotoPages>({ queryKey: photosKey(event.id) }, (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              photos: next
                ? page.photos.map((p) => (p.id === next.id ? next : p))
                : page.photos.filter((p) => p.id !== photo.id),
            })),
          }
        : data,
    );
    void queryClient.invalidateQueries({ queryKey: eventKey(event.id) });
  }

  const onSaved = (next: StudioPhoto) => {
    setCurrent(next);
    setBibs(next.bibs.join(', '));
    replaceInCache(next);
  };

  const save = useMutation({
    mutationFn: (list: string[]) => api.studio.updatePhoto(photo.id, { bibs: list }),
    onSuccess: (next) => {
      onSaved(next);
      toast('Bib numbers saved.');
    },
  });
  const toggleHidden = useMutation({
    mutationFn: () => api.studio.updatePhoto(photo.id, { hidden: !current.hidden }),
    onSuccess: (next) => {
      onSaved(next);
      toast(next.hidden ? 'Photo hidden from the gallery.' : 'Photo is back in the gallery.');
    },
  });
  const reread = useMutation({
    mutationFn: () => api.studio.rereadPhoto(photo.id),
    onSuccess: (next) => {
      onSaved(next);
      toast('Reading the bib again.');
    },
  });
  const remove = useMutation({
    mutationFn: () => api.studio.deletePhoto(photo.id),
    onSuccess: () => {
      replaceInCache(null);
      void queryClient.invalidateQueries({ queryKey: ['studio', 'events'] });
      toast('Photo deleted.');
      onClose();
    },
  });

  const error = save.error ?? toggleHidden.error ?? reread.error ?? remove.error;
  const parsed = parseBibList(bibs);
  const busy = save.isPending || toggleHidden.isPending || reread.isPending || remove.isPending;

  return (
    <Dialog title="Edit photo" onClose={onClose} wide>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          <img
            src={current.previewUrl}
            alt={`Watermarked preview${current.bibs.length ? `, bib ${current.bibs.join(', ')}` : ''}`}
            width={current.width || undefined}
            height={current.height || undefined}
            decoding="async"
            className="block h-auto w-full bg-[var(--bg-deep)] shadow-[0_0_0_1px_var(--cover-edge)]"
          />
          <p className="mt-2 text-[13px] text-muted-foreground">
            {current.photographer ? `By ${current.photographer} · ` : ''}
            {formatDateTime(current.createdAt)} · {current.width}×{current.height}
          </p>
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <BibStatusBadge status={current.bibStatus} />
            {current.hidden ? <span className="badge badge--outline">Hidden</span> : null}
          </div>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(parsed);
            }}
          >
            <TextField
              label="Bib numbers"
              mono
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={bibs}
              onChange={(e) => setBibs(e.target.value)}
              placeholder="e.g. 1024, 1025"
              hint={
                parsed.length
                  ? `Saved as ${parsed.map((b) => `#${b}`).join(', ')}`
                  : 'Separate with commas. Leave empty when no bib is visible.'
              }
              data-autofocus
            />
            <Button type="submit" variant="primary" pending={save.isPending} disabled={busy && !save.isPending}>
              Save bibs
            </Button>
          </form>
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <Button variant="outline" size="sm" onClick={() => reread.mutate()} pending={reread.isPending} disabled={busy}>
              <RefreshIcon size={16} />
              Read bib again
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => toggleHidden.mutate()}
              pending={toggleHidden.isPending}
              disabled={busy}
            >
              {current.hidden ? <ViewIcon2 size={16} /> : <HideIcon size={16} />}
              {current.hidden ? 'Show in gallery' : 'Hide from gallery'}
            </Button>
            {confirmDelete ? null : (
              <Button variant="quiet" size="sm" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <DeleteIcon size={16} />
                Delete
              </Button>
            )}
          </div>
          {confirmDelete ? (
            <div className="note flex-col items-stretch" role="alert">
              <p>
                <strong>Delete this photo?</strong> The original and its preview are gone for good. Runners
                who already bought it can't download it anymore.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="danger" size="sm" onClick={() => remove.mutate()} pending={remove.isPending}>
                  Delete photo
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
          <InlineError error={error} />
        </div>
      </div>
    </Dialog>
  );
}
