import type { EmotionSample } from '../types';
import { synthesizeSamples } from './simulated';

export function normalizeSamples(samples: EmotionSample[]): EmotionSample[] {
  const raw = samples.length > 0 ? [...samples] : synthesizeSamples(36);
  return raw.map((row, idx) => ({
    ...row,
    u: idx / Math.max(raw.length - 1, 1),
  }));
}
