/**
 * Save files one after another. Each is fetched as a blob and handed to a
 * temporary link, so the browser shows one save per file and never opens a
 * flood of tabs. Same origin only (the media routes).
 */
export async function downloadOne(url: string, filename: string): Promise<void> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

export async function downloadAll(
  files: { url: string; filename: string }[],
  onProgress: (done: number, failed: number) => void,
  signal?: AbortSignal,
): Promise<{ done: number; failed: number }> {
  let done = 0;
  let failed = 0;
  for (const file of files) {
    if (signal?.aborted) break;
    try {
      await downloadOne(file.url, file.filename);
      done += 1;
    } catch {
      failed += 1;
    }
    onProgress(done, failed);
    // A short pause keeps browsers from treating the run as a pop-up flood.
    await new Promise((r) => window.setTimeout(r, 350));
  }
  return { done, failed };
}

export function photoFilename(prefix: string, index: number): string {
  const safe = prefix.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `finishroll-${safe || 'photo'}-${String(index + 1).padStart(2, '0')}.jpg`;
}
