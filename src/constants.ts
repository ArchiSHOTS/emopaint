import type { PaintingStyleId } from './types';

/** Swatches shown for “Which colour are you feeling right now?” */
export const FEELING_SWATCHES: { hex: string; label: string }[] = [
  { hex: '#f43f5e', label: 'Rose' },
  { hex: '#f97316', label: 'Amber' },
  { hex: '#eab308', label: 'Honey' },
  { hex: '#22c55e', label: 'Sage' },
  { hex: '#14b8a6', label: 'Tide' },
  { hex: '#3b82f6', label: 'Azure' },
  { hex: '#8b5cf6', label: 'Bloom' },
  { hex: '#ec4899', label: 'Fuchsia' },
  { hex: '#94a3b8', label: 'Mist' },
  { hex: '#0f172a', label: 'Depth' },
];

export const PALETTE_PRESETS: { id: string; label: string; colors: string[] }[] = [
  { id: 'aurora', label: 'Aurora', colors: ['#4338ca', '#7c3aed', '#c026d3', '#dbeafe'] },
  { id: 'ocean', label: 'Ocean Deep', colors: ['#082f49', '#0ea5e9', '#22d3ee', '#ccfbf1'] },
  { id: 'sol', label: 'Solar', colors: ['#431407', '#ea580c', '#fbbf24', '#fef9c3'] },
  { id: 'neon', label: 'Neon Grid', colors: ['#0d1117', '#00ff88', '#ff00aa', '#7c7cff'] },
  { id: 'terra', label: 'Terra', colors: ['#3f2314', '#a16207', '#65a30d', '#fef3c7'] },
];

export const PAINTING_STYLES: { id: PaintingStyleId; title: string; blurb: string }[] = [
  { id: 'flow', title: 'Flow fields', blurb: 'Liquid strands follow your averaged expression curve.' },
  { id: 'geometric', title: 'Crystalline', blurb: 'Faceted bursts sized by arousal spikes.' },
  { id: 'ribbons', title: 'Ribbon weave', blurb: 'Parallel harmonies echo eye openness modulation.' },
  { id: 'burst', title: 'Radial flare', blurb: 'Head pose steers directional energy from the centre.' },
];

export const CAPTURE_MS_MIN = 30_000;
export const CAPTURE_MS_MAX = 60_000;
export const CAPTURE_MS_STEP = 5_000;
