import type { EmotionSample } from '../types';

export function synthesizeSamples(count: number): EmotionSample[] {
  const n = Math.max(12, count);
  const out: EmotionSample[] = [];
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 1 : i / (n - 1);
    const wave = Math.sin(u * Math.PI * 4.1) * 0.42 + Math.cos(u * Math.PI * 2.8) * 0.31;
    const smile = Math.max(0, Math.min(1, 0.45 + wave * 0.45));
    const eyeOpenness = Math.max(0, Math.min(1, 0.82 + Math.sin(u * Math.PI * 6) * 0.14));
    const yaw = Math.sin(u * Math.PI * 3) * 22;
    const pitch = Math.cos(u * Math.PI * 2.7) * 18;
    const gazeX = Math.sin(u * Math.PI * 5.3) * 0.55 + Math.cos(u * Math.PI * 2.1) * 0.2;
    const gazeY = Math.cos(u * Math.PI * 4.2) * 0.48 + Math.sin(u * Math.PI * 3.4) * 0.18;
    const gazeSpeed = Math.max(
      0,
      Math.min(1, 0.15 + Math.abs(Math.cos(u * Math.PI * 9)) * 0.55 + Math.abs(gazeX) * 0.12)
    );
    const gazeSpan = Math.min(1, (Math.abs(gazeX) + Math.abs(gazeY)) * 0.42);
    const gazeActivity = Math.min(1, gazeSpan * 0.55 + gazeSpeed * 0.85);
    const intensity = Math.min(
      1,
      smile * 0.35 +
        eyeOpenness * 0.24 +
        (Math.abs(yaw) / 38) * 0.12 +
        (Math.abs(pitch) / 32) * 0.1 +
        gazeActivity * 0.19
    );
    out.push({
      u,
      intensity,
      smile,
      eyeOpenness,
      yaw,
      pitch,
      gazeX,
      gazeY,
      gazeSpeed,
    });
  }
  return out;
}
