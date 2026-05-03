import JSZip from 'jszip';

/** Single local stamp `YYYYMMDD-HHMM` for zip name and entries (one instant). */
export function localDateTimeStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${y}${m}${day}-${h}${min}`;
}

/** Zip root name without extension, e.g. `emopaint-20260503-1430`. */
export function formatZipBasename(prefix = 'emopaint'): string {
  return `${prefix}-${localDateTimeStamp()}`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Zip containing `painting-<YYYYMMDD-HHMM>.png` and `mood-note-<YYYYMMDD-HHMM>.txt`.
 * All names share one timestamp so they stay consistent with `<prefix>-<stamp>.zip`.
 */
export async function downloadPaintingZip(
  canvas: HTMLCanvasElement,
  moodNoteText: string,
  prefix = 'emopaint'
): Promise<void> {
  const stamp = localDateTimeStamp();
  const zipBasename = `${prefix}-${stamp}`;
  const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!pngBlob) {
    throw new Error('Could not export canvas to PNG.');
  }
  const zip = new JSZip();
  zip.file(`painting-${stamp}.png`, pngBlob);
  zip.file(`mood-note-${stamp}.txt`, moodNoteText.trim(), { binary: false });
  const out = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const safe = zipBasename.replace(/[^\w.-]+/g, '_');
  triggerDownload(out, `${safe}.zip`);
}
