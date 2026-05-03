import type { EmotionSample, PaintingStyleId } from '../types';
import { hashToSeed, mulberry32 } from './random';
import { lerpRgb, tweakPalette } from './colorMath';

const FIELD_DEFAULT: Partial<Record<keyof EmotionSample, number>> = {
  intensity: 0.45,
  smile: 0,
  eyeOpenness: 0.5,
  yaw: 0,
  pitch: 0,
  gazeX: 0,
  gazeY: 0,
  gazeSpeed: 0,
};

/** Piecewise-linear sample of any numeric series field across normalized time `u`. */
export function sampleByField(
  samples: EmotionSample[],
  u: number,
  key: keyof EmotionSample
): number {
  const fallback = FIELD_DEFAULT[key] ?? 0;
  if (samples.length === 0) return fallback;
  if (samples.length === 1) return samples[0][key] as number;

  let lo = samples[0];
  let hi = samples[samples.length - 1];
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    if (u >= a.u && u <= b.u) {
      lo = a;
      hi = b;
      break;
    }
  }
  const span = hi.u - lo.u || 1;
  const t = (u - lo.u) / span;
  const a = lo[key] as number;
  const b = hi[key] as number;
  return a * (1 - t) + b * t;
}

export function sampleEnvelope(samples: EmotionSample[], u: number): number {
  return sampleByField(samples, u, 'intensity');
}

function sessionMean(samples: EmotionSample[], key: keyof EmotionSample): number {
  if (!samples.length) return 0;
  let s = 0;
  for (const row of samples) s += row[key] as number;
  return s / samples.length;
}

export type StrokeLayer = {
  path: Path2D;
  color: string;
  strokeWidth: number;
  opacity: number;
};

export type CircleLayer = { cx: number; cy: number; r: number; color: string; opacity: number };

/** Large soft ellipses for watercolour-style underpainting (drawn with blur). */
export type WashBlob = {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotation: number;
  color: string;
  opacity: number;
};

/** Filled organic / crystal shapes (shards, slow-gaze petals) under line work. */
export type FillLayer = {
  path: Path2D;
  color: string;
  opacity: number;
};

export type PaintingLayers = {
  bgColors: [string, string, string];
  /** Blurred watercolour base. */
  washBlobs: WashBlob[];
  /** Sharper translucent fills (shards, ribbon blooms). */
  softFills: FillLayer[];
  strokes: StrokeLayer[];
  circles: CircleLayer[];
  /** Deterministic seed for film grain in post. */
  postFxSeed: number;
};

function seedFromSession(
  samples: EmotionSample[],
  palette: string[],
  feelingHex: string,
  styleId: PaintingStyleId
): number {
  const sig = samples
    .map(
      (s) =>
        `${s.u.toFixed(3)}:${s.intensity.toFixed(3)}:${s.smile.toFixed(2)}:${s.gazeX.toFixed(2)}:${s.gazeY.toFixed(2)}:${s.gazeSpeed.toFixed(2)}`
    )
    .join('|');
  return hashToSeed([sig, palette.join(';'), feelingHex, styleId]);
}

function pullBase(samples: EmotionSample[]): number {
  if (!samples.length) return 0.5;
  return samples.reduce((a, b) => a + b.intensity, 0) / samples.length;
}

function mixPull(layer: number, base: number): number {
  return Math.max(0.15, Math.min(1, layer * 0.65 + base * 0.35));
}

function smileWidthScale(smile: number, eye: number): number {
  return 0.42 + smile * 1.35 + eye * 0.35;
}

function polygonShardPath(cx: number, cy: number, r: number, sides: number, rot: number): Path2D {
  const path = new Path2D();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    const jitter = 1 + (Math.sin(i * 2.71) * 0.12 + Math.cos(i * 1.93) * 0.1);
    const x = cx + Math.cos(a) * r * jitter;
    const y = cy + Math.sin(a) * r * jitter;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

function closedBezierPetal(
  cx: number,
  cy: number,
  scale: number,
  rnd: () => number,
  curl: number
): Path2D {
  const path = new Path2D();
  const a0 = rnd() * Math.PI * 2;
  const x0 = cx + Math.cos(a0) * scale * 0.2;
  const y0 = cy + Math.sin(a0) * scale * 0.15;
  path.moveTo(x0, y0);
  path.bezierCurveTo(
    cx + (rnd() - 0.5) * scale * curl,
    cy - scale * (0.35 + rnd() * 0.25),
    cx + scale * (0.35 + rnd() * 0.2),
    cy + (rnd() - 0.5) * scale * 0.3,
    cx + Math.cos(a0 + 2.8) * scale * 0.45,
    cy + Math.sin(a0 + 2.8) * scale * 0.42
  );
  path.bezierCurveTo(
    cx - scale * (0.25 + rnd() * 0.15),
    cy + scale * (0.15 + rnd() * 0.2),
    cx - scale * 0.15,
    cy - scale * 0.05,
    x0,
    y0
  );
  path.closePath();
  return path;
}

export function buildPaintingLayers(
  width: number,
  height: number,
  samples: EmotionSample[],
  basePalette: string[],
  feelingHex: string,
  hueShift: number,
  styleId: PaintingStyleId
): PaintingLayers {
  const seed = seedFromSession(samples, basePalette, feelingHex, styleId);
  const rnd = mulberry32(seed);
  const palette = tweakPalette(basePalette, hueShift);

  const c0 = palette[Math.floor(rnd() * palette.length)]!;
  const c1 = palette[Math.floor(rnd() * palette.length)]!;
  const cMid = lerpRgb(feelingHex, c1, 0.45 + rnd() * 0.35);
  const bgColors: [string, string, string] = [
    lerpRgb(c0, '#05070a', 0.35),
    lerpRgb(cMid, palette[Math.min(2, palette.length - 1)]!, 0.6),
    lerpRgb(feelingHex, '#101820', 0.55),
  ];

  const strokes: StrokeLayer[] = [];
  const circles: CircleLayer[] = [];
  const washBlobs: WashBlob[] = [];
  const softFills: FillLayer[] = [];

  const pickInt = (u: number) => sampleEnvelope(samples, u);
  const pickYaw = (u: number) => sampleByField(samples, u, 'yaw');
  const pickSmile = (u: number) => sampleByField(samples, u, 'smile');
  const pickEye = (u: number) => sampleByField(samples, u, 'eyeOpenness');
  const pickGX = (u: number) => sampleByField(samples, u, 'gazeX');
  const pickGY = (u: number) => sampleByField(samples, u, 'gazeY');
  const pickGS = (u: number) => sampleByField(samples, u, 'gazeSpeed');

  const meanGX = sessionMean(samples, 'gazeX');
  const meanGY = sessionMean(samples, 'gazeY');
  const meanGS = sessionMean(samples, 'gazeSpeed');

  /* --- Watercolour washes: composition follows gaze gently; opacity from session warmth --- */
  const washCount = 16 + Math.floor(rnd() * 12);
  const baseWarmth = pullBase(samples);
  for (let wi = 0; wi < washCount; wi++) {
    const u = rnd();
    const gx = pickGX(u) * width * 0.14;
    const gy = pickGY(u) * height * 0.12;
    const base = palette[Math.floor(rnd() * palette.length)]!;
    washBlobs.push({
      cx: width * (0.12 + rnd() * 0.76) + gx + meanGX * width * 0.05,
      cy: height * (0.1 + rnd() * 0.8) + gy + meanGY * height * 0.05,
      rx: width * (0.14 + rnd() * 0.38),
      ry: height * (0.11 + rnd() * 0.32),
      rotation: rnd() * Math.PI,
      color: lerpRgb(base, feelingHex, 0.28 + rnd() * 0.42),
      opacity: 0.055 + rnd() * 0.11 + baseWarmth * 0.045,
    });
  }

  /* Extra wash colour pools near session-mean gaze (invisible “composition guide”). */
  for (let wi = 0; wi < 4; wi++) {
    const base = palette[Math.floor(rnd() * palette.length)]!;
    washBlobs.push({
      cx: width * (0.5 + meanGX * 0.34) + (rnd() - 0.5) * width * 0.08,
      cy: height * (0.5 + meanGY * 0.3) + (rnd() - 0.5) * height * 0.08,
      rx: width * (0.22 + rnd() * 0.25),
      ry: height * (0.18 + rnd() * 0.22),
      rotation: rnd() * Math.PI,
      color: lerpRgb(base, feelingHex, 0.4),
      opacity: 0.05 + rnd() * 0.06,
    });
  }

  if (styleId === 'flow' || styleId === 'ribbons') {
    const strands = styleId === 'ribbons' ? 44 : 48;
    for (let si = 0; si < strands; si++) {
      const edge = si % 4;
      const ug = strands <= 1 ? 1 : si / (strands - 1);

      let x = rnd() * width;
      let y = rnd() * height;
      if (edge === 0) {
        x = 0;
        y = rnd() * height;
      } else if (edge === 1) {
        x = width;
        y = rnd() * height;
      } else if (edge === 2) {
        x = rnd() * width;
        y = 0;
      } else {
        x = rnd() * width;
        y = height;
      }

      /* Gaze shifts *where* the strand starts, not how dense the field is. */
      x += pickGX(ug) * width * 0.22 + meanGX * width * 0.08;
      y += pickGY(ug) * height * 0.2 + meanGY * height * 0.08;
      x = Math.max(-20, Math.min(width + 20, x));
      y = Math.max(-20, Math.min(height + 20, y));

      const path = new Path2D();
      path.moveTo(x, y);

      let ang = rnd() * Math.PI * 2 + pickGX(ug) * 0.65 + pickGY(ug) * 0.45;
      const segs = styleId === 'ribbons' ? 26 + Math.floor(rnd() * 14) : 28 + Math.floor(rnd() * 14);
      const thickPass = si % 9 === 0;

      for (let seg = 0; seg < segs; seg++) {
        const u = seg / (segs - 1 || 1);
        const pull = pickInt(u);
        const sm = pickSmile(u);
        const yawPull = Math.max(-1, Math.min(1, pickYaw(u) / 40));
        const gs = pickGS(u);
        const curl = styleId === 'ribbons' ? 0.38 : 0.58;
        const turb = (rnd() - 0.5) * 0.62 * (0.55 + sm * 0.95);
        ang +=
          turb +
          (rnd() - 0.5) * curl * (0.55 + pull * 0.85 + gs * 0.28) +
          yawPull * 0.38 +
          pickGX(u) * 0.22 +
          pickGY(u) * 0.18;

        const step =
          (11 + rnd() * 36) *
          (0.38 + pull * 0.95) *
          (0.78 + sm * 0.55 + pickSmile(rnd()) * 0.35 + gs * 0.22);

        const dx = Math.cos(ang) * step;
        const dy = Math.sin(ang) * step;

        const cx = x + dx * (0.4 + rnd() * 0.55);
        const cy = y + dy * (0.4 + rnd() * 0.55);
        const nx = Math.max(-40, Math.min(width + 40, x + dx));
        const ny = Math.max(-40, Math.min(height + 40, y + dy));
        path.quadraticCurveTo(cx, cy, nx, ny);
        x = nx;
        y = ny;
      }

      const uCol = rnd();
      const base = palette[Math.floor(uCol * palette.length)]!;
      const tint = lerpRgb(feelingHex, base, pickInt(uCol));
      const smLine = pickSmile(si / strands);
      const eyeLine = pickEye(si / strands);
      const swScale = smileWidthScale(smLine, eyeLine);

      let strokeWidth: number;
      if (styleId === 'ribbons') {
        strokeWidth =
          (1.1 + pickInt(si / strands) * 3.8 + meanGS * 0.55) * swScale * (thickPass ? 2.15 : 1);
      } else {
        strokeWidth =
          (1.35 + rnd() * 5.2 + meanGS * 0.65) * swScale * (thickPass ? 2.35 : 1);
      }

      strokes.push({
        path,
        color: tint,
        strokeWidth,
        opacity:
          0.1 +
          rnd() * 0.48 * mixPull(pickInt(rnd()), pullBase(samples)) * (thickPass ? 1.12 : 1),
      });

      /* Ribbon intersections: translucent colour pools where ribbons curl tightly. */
      if (styleId === 'ribbons' && si % 5 === 0 && pickGS(ug) < 0.42) {
        const pool = new Path2D();
        pool.arc(x, y, 18 + rnd() * 36 * smLine, 0, Math.PI * 2);
        softFills.push({
          path: pool,
          color: lerpRgb(tint, feelingHex, 0.35 + rnd() * 0.25),
          opacity: 0.06 + rnd() * 0.12,
        });
      }
    }
  }

  if (styleId === 'geometric') {
    const blobs = Math.floor(88 + rnd() * 72);
    for (let bi = 0; bi < blobs; bi++) {
      const u = rnd();
      const mag = pickInt(u);
      const sm = pickSmile(u);
      const gx = pickGX(u);
      const gy = pickGY(u);
      const gazeBlend = 0.42 + rnd() * 0.38;
      const cx =
        width * (0.28 + rnd() * 0.44 + gx * 0.16 * gazeBlend + meanGX * 0.1);
      const cy =
        height * (0.26 + rnd() * 0.46 + gy * 0.14 * gazeBlend + meanGY * 0.09);
      const base = palette[Math.floor(u * palette.length)]!;
      /* Radius driven by expression + intensity; gaze speed only lightly modulates edge sparkle. */
      circles.push({
        cx,
        cy,
        r:
          2.5 +
          rnd() *
            68 *
            mag *
            (0.62 + sm * 0.55 + pickEye(u) * 0.22 + pickGS(u) * 0.22),
        color: lerpRgb(feelingHex, base, rnd() * 0.82),
        opacity: 0.032 + rnd() * 0.52 * mixPull(mag + pickGS(u) * 0.12, pullBase(samples)),
      });
    }

    const shards = 38 + Math.floor(rnd() * 28);
    for (let si = 0; si < shards; si++) {
      const u = rnd();
      const gx = pickGX(u);
      const gy = pickGY(u);
      const cx = width * (0.5 + gx * 0.36 + (rnd() - 0.5) * 0.08);
      const cy = height * (0.5 + gy * 0.34 + (rnd() - 0.5) * 0.08);
      const sm = pickSmile(u);
      const sides = 5 + Math.floor(rnd() * 4);
      const r = 10 + rnd() * 52 * (0.45 + pickInt(u) * 0.65 + sm * 0.35);
      const path = polygonShardPath(cx, cy, r, sides, rnd() * Math.PI * 2);
      const base = palette[Math.floor(rnd() * palette.length)]!;
      softFills.push({
        path,
        color: lerpRgb(base, feelingHex, 0.25 + rnd() * 0.45),
        opacity: 0.05 + rnd() * 0.14,
      });
    }
  }

  if (styleId === 'burst') {
    const cx = width * (0.5 + meanGX * 0.22 + (rnd() - 0.5) * 0.05);
    const cy = height * (0.53 + meanGY * 0.18 + (rnd() - 0.5) * 0.045);
    const rays = Math.floor(118 + rnd() * 95 + meanGS * 28);

    /* Aurora rings between rays — stillness + warmth */
    const ringCount = 5 + Math.floor(rnd() * 5);
    const maxR = Math.min(width, height) * 0.48;
    for (let ri = 0; ri < ringCount; ri++) {
      const rr = ((ri + 1) / ringCount) * maxR * (0.55 + rnd() * 0.45);
      const path = new Path2D();
      path.arc(cx, cy, rr, 0, Math.PI * 2);
      const base = palette[Math.floor(rnd() * palette.length)]!;
      strokes.push({
        path,
        color: lerpRgb(base, feelingHex, 0.4 + rnd() * 0.35),
        strokeWidth: 0.35 + rnd() * 1.1,
        opacity: 0.04 + rnd() * 0.09,
      });
    }

    for (let rayI = 0; rayI < rays; rayI++) {
      const u = rnd();
      const mag = pickInt(u);
      const sm = pickSmile(u);
      const yawBias = (((pickYaw(u) + 180) % 360) / 360) * Math.PI * 2 * 0.35;
      const gazeTurn = (pickGX(u) + pickGY(u)) * 0.5 + pickGS(u) * 0.35;
      const ang = rnd() * Math.PI * 2 + yawBias + gazeTurn;
      const reach = Math.hypot(width, height) * (0.11 + rnd() * 0.84 * mag);
      const jitter = rnd() * 18 * (mag * 0.65 + pickGS(u) * 0.28);

      const path = new Path2D();
      path.moveTo(cx + Math.cos(ang) * jitter, cy + Math.sin(ang) * jitter);

      const c1x = cx + Math.cos(ang + 0.2) * reach * (0.45 + rnd() * 0.2);
      const c1y = cy + Math.sin(ang + 0.08) * reach * (0.45 + rnd() * 0.2);
      path.quadraticCurveTo(c1x, c1y, cx + Math.cos(ang) * reach, cy + Math.sin(ang) * reach);

      const base = palette[Math.floor(rnd() * palette.length)]!;
      strokes.push({
        path,
        color: lerpRgb(base, feelingHex, rnd() * 0.5),
        strokeWidth:
          (0.55 + rnd() * 6.8 * mixPull(mag + pickGS(u) * 0.15, pullBase(samples))) *
          smileWidthScale(sm, pickEye(u)),
        opacity: 0.11 + rnd() * 0.54,
      });
    }

    /* Soft radial glow discs for depth */
    for (let gi = 0; gi < 6; gi++) {
      const path = new Path2D();
      path.arc(
        cx + (rnd() - 0.5) * width * 0.06,
        cy + (rnd() - 0.5) * height * 0.06,
        rnd() * Math.min(width, height) * 0.14,
        0,
        Math.PI * 2
      );
      softFills.push({
        path,
        color: lerpRgb(palette[Math.floor(rnd() * palette.length)]!, feelingHex, 0.5),
        opacity: 0.04 + rnd() * 0.07,
      });
    }
  }

  /* Slow gaze “petal” loops — emotional burst splatter when intensity spikes */
  const petalCount = Math.floor(10 + rnd() * 18);
  for (let pi = 0; pi < petalCount; pi++) {
    const u = rnd();
    const gs = pickGS(u);
    const gint = pickInt(u);
    const sm = pickSmile(u);
    if (gs > 0.38 && gint > 0.45 && rnd() < 0.55) {
      const ox = width * (0.5 + pickGX(u) * 0.42);
      const oy = height * (0.5 + pickGY(u) * 0.36);
      const scale = 28 + rnd() * 90 * gint;
      softFills.push({
        path: closedBezierPetal(ox, oy, scale, rnd, 0.85 + sm * 0.35),
        color: lerpRgb(feelingHex, palette[Math.floor(rnd() * palette.length)]!, 0.35),
        opacity: 0.045 + rnd() * 0.1,
      });
    }
  }

  /* Concentric calm ripples: low gaze speed + elevated smile */
  const rippleCenters = 2 + Math.floor(rnd() * 3);
  for (let rc = 0; rc < rippleCenters; rc++) {
    const u = rnd();
    if (pickGS(u) < 0.22 && pickSmile(u) > 0.38) {
      const ox = width * (0.5 + pickGX(u) * 0.35);
      const oy = height * (0.5 + pickGY(u) * 0.32);
      for (let ring = 1; ring <= 4; ring++) {
        const path = new Path2D();
        path.arc(ox, oy, ring * (14 + rnd() * 22), 0, Math.PI * 2);
        strokes.push({
          path,
          color: lerpRgb(palette[Math.floor(rnd() * palette.length)]!, feelingHex, 0.55),
          strokeWidth: 0.45 + rnd() * 0.35,
          opacity: 0.05 + rnd() * 0.06,
        });
      }
    }
  }

  const detailCount = Math.floor(38 + rnd() * 95 * (0.42 + pullBase(samples) * 0.45 + meanGS * 0.35));
  for (let di = 0; di < detailCount; di++) {
    const u = rnd();
    const gs = pickGS(u);
    const gint = pickInt(u);
    const sm = pickSmile(u);
    /* Fewer hairlines when gaze is busy — density follows emotion more than saccades. */
    if (gs < 0.06 && rnd() > 0.14 + gint * 0.35 + sm * 0.12) continue;

    const gx = pickGX(u);
    const gy = pickGY(u);
    const ox = width * (0.5 + gx * 0.46);
    const oy = height * (0.5 + gy * 0.4);

    const path = new Path2D();
    path.moveTo(ox + (rnd() - 0.5) * 22 * (0.18 + gs * 0.35), oy + (rnd() - 0.5) * 20 * (0.18 + gs * 0.35));
    const scatter = 32 + rnd() * 125 * (0.32 + gs * 0.65 + gint * 0.45);
    path.quadraticCurveTo(
      ox + (rnd() - 0.5) * scatter,
      oy + (rnd() - 0.5) * scatter,
      ox + (rnd() - 0.5) * scatter * 1.55,
      oy + (rnd() - 0.5) * scatter * 1.55
    );

    strokes.push({
      path,
      color: lerpRgb(feelingHex, palette[Math.floor(rnd() * palette.length)]!, 0.32 + rnd() * 0.38),
      strokeWidth:
        (0.26 + rnd() * 2.15 * (0.35 + sm * 1.45 + gint * 0.42 + gs * 0.35)) * smileWidthScale(sm, pickEye(u)),
      opacity: 0.028 + rnd() * 0.24 * (0.38 + gint * 0.65 + sm * 0.42 + gs * 0.35),
    });
  }

  /* Splatter specks on high-intensity beats */
  const splats = Math.floor(60 + rnd() * 140 * (0.35 + pullBase(samples)));
  for (let si = 0; si < splats; si++) {
    const u = rnd();
    const gint = pickInt(u);
    if (gint < 0.42 && rnd() > 0.25) continue;
    const gx = pickGX(u);
    const gy = pickGY(u);
    circles.push({
      cx: width * (0.5 + gx * 0.48) + (rnd() - 0.5) * 40,
      cy: height * (0.5 + gy * 0.42) + (rnd() - 0.5) * 40,
      r: 0.8 + rnd() * 3.2 * (0.45 + gint),
      color: lerpRgb(feelingHex, palette[Math.floor(rnd() * palette.length)]!, rnd() * 0.55),
      opacity: 0.04 + rnd() * 0.18 * gint,
    });
  }

  const postFxSeed = hashToSeed([String(seed), 'postfx', String(washBlobs.length)]);

  return { bgColors, washBlobs, softFills, strokes, circles, postFxSeed };
}

function drawWashBlobs(ctx: CanvasRenderingContext2D, washes: WashBlob[]): void {
  ctx.save();
  ctx.filter = 'blur(22px)';
  ctx.globalCompositeOperation = 'source-over';
  for (const w of washes) {
    ctx.globalAlpha = Math.min(1, w.opacity * 1.35);
    ctx.fillStyle = w.color;
    ctx.beginPath();
    ctx.ellipse(w.cx, w.cy, w.rx, w.ry, w.rotation, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSoftFills(ctx: CanvasRenderingContext2D, fills: FillLayer[]): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  for (const f of fills) {
    ctx.globalAlpha = f.opacity;
    ctx.fillStyle = f.color;
    ctx.fill(f.path);
  }
  ctx.restore();
}

function applyFilmGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number
): void {
  const rnd = mulberry32(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 3800; i++) {
    ctx.globalAlpha = 0.012 + rnd() * 0.038;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.85)';
    ctx.fillRect(rnd() * width, rnd() * height, 1.2 + rnd() * 1.8, 1.2 + rnd() * 1.8);
  }
  ctx.restore();
}

function applyVignette(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const cx = width * 0.5;
  const cy = height * 0.52;
  const dim = Math.max(width, height);
  const g = ctx.createRadialGradient(cx, cy, dim * 0.22, cx, cy, dim * 0.78);
  g.addColorStop(0, 'rgba(15,18,26,0)');
  g.addColorStop(0.55, 'rgba(8,10,16,0.15)');
  g.addColorStop(1, 'rgba(3,4,8,0.52)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** Soft halo on bright strokes — snapshot canvas first to avoid undefined self-reads. */
function applyBloomApprox(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const canvas = ctx.canvas;
  const temp = document.createElement('canvas');
  temp.width = canvas.width;
  temp.height = canvas.height;
  const tctx = temp.getContext('2d');
  if (!tctx) return;
  tctx.drawImage(canvas, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.filter = 'blur(12px)';
  ctx.globalAlpha = 0.2;
  ctx.drawImage(temp, -10, -10, width + 20, height + 20);
  ctx.restore();
}

export function drawPaintingLayers(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layers: PaintingLayers
): void {
  const [g0, g1, g2] = layers.bgColors;
  const grd = ctx.createLinearGradient(0, 0, width, height);
  grd.addColorStop(0, g0);
  grd.addColorStop(0.52, g1);
  grd.addColorStop(1, g2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, width, height);

  drawWashBlobs(ctx, layers.washBlobs);
  drawSoftFills(ctx, layers.softFills);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const c of layers.circles) {
    ctx.globalAlpha = c.opacity;
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const s of layers.strokes) {
    ctx.globalAlpha = s.opacity;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(s.path);
  }
  ctx.restore();

  /* Soft glow on bright additive stack — uses current canvas as source. */
  applyBloomApprox(ctx, width, height);

  applyVignette(ctx, width, height);
  applyFilmGrain(ctx, width, height, layers.postFxSeed);
}
