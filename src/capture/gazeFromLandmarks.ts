/** Normalized landmark from MediaPipe (x,y in ~0…1 image space). */
export type LM = { x: number; y: number; z?: number };

/** Iris centres in the 478-point mesh (468 face + 10 iris). */
const LEFT_IRIS_CENTER = 468;
const RIGHT_IRIS_CENTER = 473;

/** Eye corners for horizontal extent (MediaPipe Face Mesh topology). */
const R_OUTER = 33;
const R_INNER = 133;
const L_OUTER = 263;
const L_INNER = 362;

/** Upper / lower lids for vertical extent (approximate). */
const R_UPPER = 159;
const R_LOWER = 145;
const L_UPPER = 386;
const L_LOWER = 374;

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/**
 * Maps iris position relative to eye corners to approximate gaze in [-1, 1].
 * Falls back to eyelid-only centroid offset when iris vertices are missing (< 474 landmarks).
 */
export function estimateGaze(lm: LM[] | undefined): { gazeX: number; gazeY: number } {
  if (!lm || lm.length < 4) return { gazeX: 0, gazeY: 0 };

  const pick = (i: number): LM | undefined => lm[i];

  const hasIris = lm.length > RIGHT_IRIS_CENTER;

  if (hasIris) {
    const li = pick(LEFT_IRIS_CENTER);
    const ri = pick(RIGHT_IRIS_CENTER);
    const lo = pick(L_OUTER);
    const liIn = pick(L_INNER);
    const ro = pick(R_OUTER);
    const riIn = pick(R_INNER);
    const lu = pick(L_UPPER);
    const ll = pick(L_LOWER);
    const ru = pick(R_UPPER);
    const rl = pick(R_LOWER);

    if (li && ri && lo && liIn && ro && riIn) {
      const lMidX = (lo.x + liIn.x) / 2;
      const lMidY = lu && ll ? (lu.y + ll.y) / 2 : (lo.y + liIn.y) / 2;
      const lHalfW = Math.abs(lo.x - liIn.x) * 0.45 + 1e-6;
      const lHalfH =
        lu && ll
          ? Math.max(0.04, Math.abs(lu.y - ll.y) * 0.38)
          : Math.max(0.05, Math.abs(lo.y - liIn.y) * 0.42);

      const rMidX = (ro.x + riIn.x) / 2;
      const rMidY = ru && rl ? (ru.y + rl.y) / 2 : (ro.y + riIn.y) / 2;
      const rHalfW = Math.abs(ro.x - riIn.x) * 0.45 + 1e-6;
      const rHalfH =
        ru && rl
          ? Math.max(0.04, Math.abs(ru.y - rl.y) * 0.38)
          : Math.max(0.05, Math.abs(ro.y - riIn.y) * 0.42);

      const lgX = (li.x - lMidX) / lHalfW;
      const lgY = lHalfH > 1e-5 ? (li.y - lMidY) / lHalfH : 0;
      const rgX = (ri.x - rMidX) / rHalfW;
      const rgY = rHalfH > 1e-5 ? (ri.y - rMidY) / rHalfH : 0;

      return {
        gazeX: clamp((lgX + rgX) / 2, -1.2, 1.2),
        gazeY: clamp((lgY + rgY) / 2, -1.2, 1.2),
      };
    }
  }

  return gazeFallbackNoIris(lm);
}

/** Rough gaze proxy from eye region vs nose when iris landmarks are unavailable. */
function gazeFallbackNoIris(lm: LM[]): { gazeX: number; gazeY: number } {
  const ro = lm[R_OUTER];
  const ri = lm[R_INNER];
  const lo = lm[L_OUTER];
  const li = lm[L_INNER];
  const nose = lm[1] ?? lm[4];
  if (!ro || !ri || !lo || !li || !nose) return { gazeX: 0, gazeY: 0 };

  const rCx = (ro.x + ri.x) / 2;
  const lCx = (lo.x + li.x) / 2;
  const eyeMidX = (rCx + lCx) / 2;
  const gazeX = clamp(((rCx + lCx) / 2 - nose.x) * 8, -1, 1);

  const rCy = (ro.y + ri.y) / 2;
  const lCy = (lo.y + li.y) / 2;
  const gazeY = clamp(((rCy + lCy) / 2 - nose.y) * 7 - 0.15, -1, 1);

  void eyeMidX;
  return { gazeX, gazeY };
}
