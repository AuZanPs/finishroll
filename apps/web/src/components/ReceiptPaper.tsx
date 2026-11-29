export type ReceiptLine = { title: string; sub?: string; value?: string };

/**
 * "Finishroll receipt": the purchase printed on thermal paper, light in both
 * modes. With `print`, the slip feeds down out of the slot once (skipped
 * under reduced motion).
 */
export function ReceiptPaper({
  caption,
  title,
  meta,
  head,
  lines,
  totals,
  stamp,
  stampSoft = false,
  thanks = 'Thanks for running.',
  foot = 'Finishroll · Race photos by bib number',
  print = false,
}: {
  caption: string;
  title: string;
  meta: string[];
  head: [string, string, string];
  lines: ReceiptLine[];
  totals: { label: string; value: string; strong?: boolean }[];
  stamp?: string;
  stampSoft?: boolean;
  thanks?: string;
  foot?: string;
  print?: boolean;
}) {
  return (
    <div className={`receipt-feed${print ? ' receipt-feed--print' : ''}`}>
      <figure className="receipt-paper">
        <figcaption className="sr-only">{caption}</figcaption>
        <p className="receipt-paper__brand">Finishroll</p>
        <p className="receipt-paper__title">{title}</p>
        {meta.map((line) => (
          <p key={line} className="receipt-paper__meta">
            {line}
          </p>
        ))}
        <hr className="receipt-paper__rule" />
        <p className="receipt-paper__head" aria-hidden="true">
          <span>{head[0]}</span>
          <span>{head[1]}</span>
          <span>{head[2]}</span>
        </p>
        <hr className="receipt-paper__rule" />
        <ol className="receipt-paper__lines">
          {lines.map((line, i) => (
            <li key={`${i}-${line.title}`} title={line.sub ? `${line.title} · ${line.sub}` : line.title}>
              <span className="receipt-paper__qty">{String(i + 1).padStart(2, '0')}</span>
              <span className="receipt-paper__item">
                {line.title}
                {line.sub ? <span className="receipt-paper__sub"> · {line.sub}</span> : null}
              </span>
              <span className="receipt-paper__value">{line.value ?? ''}</span>
            </li>
          ))}
        </ol>
        <hr className="receipt-paper__rule" />
        <dl className="receipt-paper__totals">
          {totals.map((row) => (
            <div key={row.label} className={row.strong ? 'is-strong' : undefined}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
        {stamp ? (
          <p className={`receipt-paper__stamp${stampSoft ? ' receipt-paper__stamp--soft' : ''}`}>{stamp}</p>
        ) : null}
        <hr className="receipt-paper__rule" />
        <p className="receipt-paper__thanks">{thanks}</p>
        <span className="receipt-paper__barcode" aria-hidden="true" />
        <p className="receipt-paper__foot">{foot}</p>
      </figure>
    </div>
  );
}
