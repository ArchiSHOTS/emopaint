import type { EmotionSample } from '../types';
import { estimateGaze, type LM } from './gazeFromLandmarks';

/**
 * Combines mouth/eye blendshapes, head proxy from nose, **iris-based gaze**, and **gaze speed**
 * into one scalar `intensity` plus channels used by the painter.
 */
export function composeEmotionSample(
  landmarks: LM[] | undefined,
  blendCategories: { categoryName?: string; score: number }[] | undefined,
  prevGaze: { x: number; y: number } | null
): Omit<EmotionSample, 'u'> {
  const m: Record<string, number> = {};
  if (blendCategories) {
    for (const c of blendCategories) {
      if (c.categoryName) m[c.categoryName] = c.score;
    }
  }

  const left = m['mouthSmileLeft'] ?? 0;
  const right = m['mouthSmileRight'] ?? 0;
  const smile = m['mouthSmile'] ?? (left + right) / 2;

  const blink = ((m['eyeBlinkLeft'] ?? 0) + (m['eyeBlinkRight'] ?? 0)) / 2;
  const eyeOpenness = Math.max(0, Math.min(1, 1 - blink * 1.15));

  let yaw = 0;
  let pitch = 0;
  if (landmarks && landmarks.length > 1) {
    const nose = landmarks[1] ?? landmarks[4];
    if (nose) {
      yaw = (nose.x - 0.5) * 95;
      pitch = (nose.y - 0.52) * 85;
    }
  }

  const smileClamped = Math.max(0, Math.min(1, smile));
  const yawNorm = Math.max(0, Math.min(1, Math.abs(yaw) / 38));
  const pitchNorm = Math.max(0, Math.min(1, Math.abs(pitch) / 32));

  const { gazeX, gazeY } = estimateGaze(landmarks);

  let gazeSpeed = 0;
  if (prevGaze) {
    const dx = gazeX - prevGaze.x;
    const dy = gazeY - prevGaze.y;
    gazeSpeed = Math.min(1, Math.hypot(dx, dy) * 22);
  }

  const gazeStillness = 1 - gazeSpeed;
  const gazeSpan = Math.min(1, (Math.abs(gazeX) + Math.abs(gazeY)) * 0.42);
  const gazeActivity = Math.min(
    1,
    gazeSpan * 0.55 + gazeSpeed * 0.85 + (1 - gazeStillness) * 0.15
  );

  /** Expression-forward mix: gaze biases placement downstream, not global “energy”. */
  const intensity = Math.min(
    1,
    smileClamped * 0.35 +
      eyeOpenness * 0.24 +
      yawNorm * 0.12 +
      pitchNorm * 0.1 +
      gazeActivity * 0.19
  );

  return {
    intensity,
    smile: smileClamped,
    eyeOpenness,
    yaw,
    pitch,
    gazeX,
    gazeY,
    gazeSpeed,
  };
}
