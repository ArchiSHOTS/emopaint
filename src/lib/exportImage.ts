export function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string): void {
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.click();
}

export async function shareOrDownloadCanvas(canvas: HTMLCanvasElement): Promise<void> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    downloadCanvasPng(canvas, 'emotion-painting.png');
    return;
  }
  const file = new File([blob], 'emotion-painting.png', { type: 'image/png' });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: 'Emotion painting',
        text: 'Painted from facial expressions in the browser.',
      });
      return;
    } catch {
      // user cancelled or share failed
    }
  }
  downloadCanvasPng(canvas, 'emotion-painting.png');
}
