import { useEffect, useRef, type RefObject } from 'react';
import { buildPaintingLayers, drawPaintingLayers } from '../art/buildPainting';
import type { EmotionSample, PaintingStyleId } from '../types';

type Props = {
  width: number;
  height: number;
  samples: EmotionSample[];
  palette: string[];
  feelingHex: string;
  hueShift: number;
  styleId: PaintingStyleId;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
};

export function PaintingCanvas({
  width,
  height,
  samples,
  palette,
  feelingHex,
  hueShift,
  styleId,
  canvasRef: externalRef,
}: Props) {
  const localRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = externalRef ?? localRef;

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || width <= 0 || height <= 0) return;
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    el.width = Math.floor(width * dpr);
    el.height = Math.floor(height * dpr);
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;

    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const layers = buildPaintingLayers(width, height, samples, palette, feelingHex, hueShift, styleId);
    drawPaintingLayers(ctx, width, height, layers);
  }, [canvasRef, feelingHex, height, hueShift, palette, samples, styleId, width]);

  return (
    <canvas ref={canvasRef} className="painting-canvas" aria-label="Generated emotional painting" />
  );
}
