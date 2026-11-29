import { useState, type ReactNode } from 'react';
import { CheckIcon } from './icons';

/**
 * A photo in a grid: square corners and a crisp 1px edge, like a print.
 * The frame is a button (open it, or select it on a paid event), so Space
 * and Enter work; `bar` holds the controls under it. The image reserves its
 * shape before it loads and fades in over the surface fill.
 */
export function PhotoTile({
  src,
  width,
  height,
  label,
  alt,
  onActivate,
  selected,
  selectable = false,
  dim = false,
  bar,
  overlay,
}: {
  src: string;
  width: number;
  height: number;
  /** What pressing the frame does, for assistive tech. */
  label: string;
  /** What the photo is ("Runner photo for bib 1024, 3 of 12"). */
  alt: string;
  onActivate: () => void;
  selected?: boolean;
  selectable?: boolean;
  dim?: boolean;
  bar?: ReactNode;
  overlay?: ReactNode;
}) {
  const [loaded, setLoaded] = useState(false);
  const portrait = height > width;
  return (
    <figure className="photo-tile" data-selected={selected ? 'true' : undefined}>
      <button
        type="button"
        className={`photo-tile__frame${portrait ? ' photo-tile__frame--portrait' : ''}`}
        onClick={onActivate}
        aria-label={`${alt}. ${label}`}
        aria-pressed={selectable ? Boolean(selected) : undefined}
      >
        <img
          className={`photo-tile__img${dim ? ' photo-tile__dim' : ''}`}
          src={src}
          alt=""
          width={width || undefined}
          height={height || undefined}
          loading="lazy"
          decoding="async"
          data-loaded={loaded ? 'true' : undefined}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
        />
        {selectable ? (
          <span className="photo-tile__check" aria-hidden="true">
            {selected ? <CheckIcon size={16} strokeWidth={2.4} /> : null}
          </span>
        ) : null}
        {overlay}
      </button>
      {bar ? <figcaption className="photo-tile__bar">{bar}</figcaption> : null}
    </figure>
  );
}
