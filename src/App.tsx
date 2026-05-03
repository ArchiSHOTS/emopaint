import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CAPTURE_MS_MAX,
  CAPTURE_MS_MIN,
  CAPTURE_MS_STEP,
  FEELING_SWATCHES,
  PAINTING_STYLES,
  PALETTE_PRESETS,
} from './constants';
import type { EmotionSample, PaintingStyleId } from './types';
import { PaintingCanvas } from './components/PaintingCanvas';
import { LandingScreen } from './components/LandingScreen';
import { CaptureStage } from './capture/CaptureStage';
import { AppShell } from './components/AppShell';
import { addWallImage } from './lib/emowallDb';
import { shareOrDownloadCanvas } from './lib/exportImage';
import { countWords, MAX_MOOD_WORDS, normalizeMoodNote } from './lib/moodNote';
import { downloadPaintingZip } from './lib/zipDownload';

type Phase = 'idle' | 'capturing' | 'complete';

const LANDING_STORAGE_KEY = 'emopaint-landing-accepted';

/** Matches `max-width: 1100px` shell — stacked layout where camera sits below config. */
const MOBILE_SHELL_MQ = '(max-width: 1100px)';

function readLandingAccepted(): boolean {
  try {
    return sessionStorage.getItem(LANDING_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function defaultSessionSettings() {
  return {
    feelingHex: FEELING_SWATCHES[5]!.hex,
    paletteId: PALETTE_PRESETS[0]!.id,
    styleId: 'flow' as PaintingStyleId,
    captureMs: 45_000,
    hueShift: 0,
  };
}

function PaletteDots({ colors }: { colors: string[] }) {
  return (
    <span className="palette-dots" aria-hidden>
      {colors.map((hex, i) => (
        <span key={i} className="palette-dot" style={{ backgroundColor: hex }} />
      ))}
    </span>
  );
}

export default function App() {
  const rightColRef = useRef<HTMLDivElement>(null);
  const outputScrollAnchorRef = useRef<HTMLDivElement>(null);
  const opticalColRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wallSavedKeyRef = useRef<string | null>(null);
  const paletteDropdownRef = useRef<HTMLDivElement>(null);

  const defaults = useMemo(() => defaultSessionSettings(), []);
  const [passedLanding, setPassedLanding] = useState(readLandingAccepted);
  const [captureGeneration, setCaptureGeneration] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [feelingHex, setFeelingHex] = useState(defaults.feelingHex);
  const [paletteId, setPaletteId] = useState(defaults.paletteId);
  const [styleId, setStyleId] = useState<PaintingStyleId>(defaults.styleId);
  const [captureMs, setCaptureMs] = useState(defaults.captureMs);
  const [hueShift, setHueShift] = useState(defaults.hueShift);
  const [paletteMenuOpen, setPaletteMenuOpen] = useState(false);

  const [liveSamples, setLiveSamples] = useState<EmotionSample[]>([]);
  const [finalSamples, setFinalSamples] = useState<EmotionSample[]>([]);
  const [exporting, setExporting] = useState<'idle' | 'save' | 'share'>('idle');
  const [moodNote, setMoodNote] = useState('');

  /** Snapshot of paint inputs when a session arms — survives left-column reset after capture. */
  const [canvasParams, setCanvasParams] = useState(() => {
    const d = defaultSessionSettings();
    const pal = PALETTE_PRESETS.find((p) => p.id === d.paletteId)?.colors ?? PALETTE_PRESETS[0]!.colors;
    return {
      feelingHex: d.feelingHex,
      palette: pal,
      hueShift: d.hueShift,
      styleId: d.styleId as PaintingStyleId,
    };
  });

  const paletteColors = useMemo(() => {
    const found = PALETTE_PRESETS.find((p) => p.id === paletteId);
    return found?.colors ?? PALETTE_PRESETS[0]!.colors;
  }, [paletteId]);

  const selectedPalette = useMemo(() => {
    return PALETTE_PRESETS.find((p) => p.id === paletteId) ?? PALETTE_PRESETS[0]!;
  }, [paletteId]);

  const [pictureSize, setPictureSize] = useState({ w: 340, h: Math.round((340 * 4) / 3) });

  const layoutPicture = useCallback(() => {
    const el = rightColRef.current;
    const maxW = el ? el.clientWidth - 16 : Math.min(window.innerWidth - 48, 440);
    const max = Math.min(maxW, 520);
    const w = Math.max(220, max);
    const h = Math.round((w * 4) / 3);
    setPictureSize({ w, h });
  }, []);

  const resetSettings = useCallback(() => {
    const d = defaultSessionSettings();
    setFeelingHex(d.feelingHex);
    setPaletteId(d.paletteId);
    setStyleId(d.styleId);
    setCaptureMs(d.captureMs);
    setHueShift(d.hueShift);
  }, []);

  const markDuration = (delta: number) => {
    setCaptureMs((ms) => {
      const n = Math.round((ms + delta) / CAPTURE_MS_STEP) * CAPTURE_MS_STEP;
      return Math.max(CAPTURE_MS_MIN, Math.min(CAPTURE_MS_MAX, n));
    });
  };

  const scrollOpticalColumnIntoView = useCallback(() => {
    if (typeof window === 'undefined' || !window.matchMedia(MOBILE_SHELL_MQ).matches) return;
    const el = opticalColRef.current;
    if (!el) return;
    const run = () => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    };
    requestAnimationFrame(() => {
      requestAnimationFrame(run);
    });
  }, []);

  const startSession = () => {
    wallSavedKeyRef.current = null;
    setMoodNote('');
    setCanvasParams({
      feelingHex,
      palette: paletteColors,
      hueShift,
      styleId,
    });
    setLiveSamples([]);
    setFinalSamples([]);
    setCaptureGeneration((g) => g + 1);
    setPhase('capturing');
    scrollOpticalColumnIntoView();
  };

  const restartCaptureAfterObstruction = useCallback(() => {
    setLiveSamples([]);
    setCaptureGeneration((g) => g + 1);
  }, []);

  const onCaptureDone = useCallback(
    (s: EmotionSample[]) => {
      setFinalSamples(s);
      setLiveSamples(s);
      resetSettings();
      setPhase('complete');
    },
    [resetSettings]
  );

  const abortCapture = () => {
    setPhase('idle');
    setLiveSamples([]);
  };

  const enterAppFromLanding = useCallback(() => {
    try {
      sessionStorage.setItem(LANDING_STORAGE_KEY, '1');
    } catch {
      /* ignore quota / private mode */
    }
    setPassedLanding(true);
  }, []);

  const sharePainting = async () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      window.alert('Canvas not ready yet.');
      return;
    }
    setExporting('share');
    try {
      await shareOrDownloadCanvas(canvas);
    } finally {
      setExporting('idle');
    }
  };

  const downloadZipBundle = async () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      window.alert('Canvas not ready yet.');
      return;
    }
    setExporting('save');
    try {
      await downloadPaintingZip(canvas, moodNote);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Download failed.');
    } finally {
      setExporting('idle');
    }
  };

  const sessionWallKey = useMemo(() => {
    if (phase !== 'complete' || finalSamples.length === 0) return '';
    const first = finalSamples[0]!;
    const last = finalSamples[finalSamples.length - 1]!;
    return `${finalSamples.length}:${first.u}:${last.u}:${canvasParams.styleId}`;
  }, [phase, finalSamples, canvasParams.styleId]);

  useEffect(() => {
    if (!sessionWallKey || !canvasRef.current) return;
    if (wallSavedKeyRef.current === sessionWallKey) return;
    const handle = window.setTimeout(() => {
      const c = canvasRef.current;
      if (!c) return;
      c.toBlob((blob) => {
        if (!blob) return;
        wallSavedKeyRef.current = sessionWallKey;
        void addWallImage(blob).catch(() => {
          wallSavedKeyRef.current = null;
        });
      }, 'image/png');
    }, 280);
    return () => clearTimeout(handle);
  }, [sessionWallKey]);

  useEffect(() => {
    if (phase === 'capturing') setPaletteMenuOpen(false);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'complete' || finalSamples.length === 0) return;
    if (typeof window === 'undefined' || !window.matchMedia(MOBILE_SHELL_MQ).matches) return;

    const tid = window.setTimeout(() => {
      const el = outputScrollAnchorRef.current;
      if (!el) return;
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const behavior: ScrollBehavior = reduceMotion ? 'auto' : 'smooth';
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          el.scrollIntoView({ behavior, block: 'start', inline: 'nearest' });
        });
      });
    }, 240);

    return () => clearTimeout(tid);
  }, [phase, finalSamples.length]);

  useEffect(() => {
    if (!paletteMenuOpen) return;
    const onDocPointer = (e: PointerEvent) => {
      const el = paletteDropdownRef.current;
      if (el && !el.contains(e.target as Node)) setPaletteMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPaletteMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDocPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDocPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [paletteMenuOpen]);

  useLayoutEffect(() => {
    layoutPicture();
    const onResize = () => layoutPicture();
    window.addEventListener('resize', onResize);
    let ro: ResizeObserver | undefined;
    const el = rightColRef.current;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => layoutPicture());
      ro.observe(el);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [layoutPicture, phase, finalSamples.length, liveSamples.length]);

  const settingsLocked = phase === 'capturing';
  const samplesForCanvas =
    phase === 'capturing' ? liveSamples : phase === 'complete' ? finalSamples : [];

  const onMoodNoteChange = (raw: string) => {
    setMoodNote(normalizeMoodNote(raw, MAX_MOOD_WORDS));
  };

  if (!passedLanding) {
    return (
      <AppShell>
        <LandingScreen onContinue={enterAppFromLanding} />
      </AppShell>
    );
  }

  return (
    <AppShell>
    <div className="shell">
      <aside className="col-left">
        <div className="col-left-body">
          <div className="col-brand">
            <h2 className="brand-config">Configuration</h2>
          </div>

          <fieldset className="settings-fieldset" disabled={settingsLocked}>
            <legend className="sr-only">Session parameters</legend>

            <section className="section compact">
              <h2 className="section-title section-title--multiline">What colour are you feeling today?</h2>
              <div className="swatch-grid swatch-grid--compact">
                {FEELING_SWATCHES.map((x) => {
                  const on = feelingHex === x.hex;
                  return (
                    <button
                      key={x.hex}
                      type="button"
                      className={`swatch ${on ? 'swatch-on' : ''}`}
                      style={{ backgroundColor: x.hex }}
                      title={x.label}
                      aria-label={x.label}
                      aria-pressed={on}
                      onClick={() => setFeelingHex(x.hex)}
                    >
                      {on ? <span className="swatch-tick">✓</span> : null}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="section compact">
              <span className="section-label" id="palette-label">
                Palette
              </span>
              <div
                className={`palette-dropdown${paletteMenuOpen ? ' palette-dropdown--open' : ''}`}
                ref={paletteDropdownRef}
              >
                <button
                  type="button"
                  id="palette-trigger"
                  className="palette-dropdown-trigger"
                  aria-expanded={paletteMenuOpen}
                  aria-haspopup="listbox"
                  aria-labelledby="palette-label"
                  aria-controls="palette-listbox"
                  onClick={() => setPaletteMenuOpen((o) => !o)}
                >
                  <span className="palette-dropdown-trigger-inner">
                    <PaletteDots colors={selectedPalette.colors} />
                    <span className="palette-dropdown-label">{selectedPalette.label}</span>
                  </span>
                  <span className="palette-dropdown-chevron" aria-hidden />
                </button>
                <ul
                  className="palette-dropdown-list"
                  role="listbox"
                  aria-labelledby="palette-label"
                  id="palette-listbox"
                  hidden={!paletteMenuOpen}
                >
                  {PALETTE_PRESETS.map((p) => {
                    const on = paletteId === p.id;
                    return (
                      <li key={p.id} className="palette-dropdown-li" role="presentation">
                        <button
                          type="button"
                          role="option"
                          tabIndex={paletteMenuOpen ? 0 : -1}
                          aria-selected={on}
                          className={`palette-dropdown-option${on ? ' palette-dropdown-option--on' : ''}`}
                          onClick={() => {
                            setPaletteId(p.id);
                            setPaletteMenuOpen(false);
                          }}
                        >
                          <PaletteDots colors={p.colors} />
                          <span>{p.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>

            <section className="section compact">
              <h2 className="section-title">Hue shift</h2>
              <p className="hue-poles">
                <span className="hue-pole hue-pole--cool">Cooler</span>
                <span className="hue-pole-spacer" aria-hidden>
                  ·
                </span>
                <span className="hue-pole hue-pole--warm">Warmer</span>
              </p>
              <input
                type="range"
                className="hue-slider"
                min={-36}
                max={36}
                step={3}
                value={hueShift}
                onChange={(e) => setHueShift(Number(e.target.value))}
                aria-valuemin={-36}
                aria-valuemax={36}
                aria-valuenow={hueShift}
                aria-label="Hue shift: cooler to warmer"
              />
              <p className="hue-value" aria-live="polite">
                {hueShift > 0 ? `+${hueShift}°` : `${hueShift}°`}
              </p>
            </section>

            <section className="section compact">
              <h2 className="section-title section-title--multiline">Select your painting style</h2>
              <div className="style-list style-list--compact">
                {PAINTING_STYLES.map((s) => {
                  const on = styleId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      className={`style-row ${on ? 'style-row-on' : ''}`}
                      onClick={() => setStyleId(s.id)}
                    >
                      <span className="style-title">{s.title}</span>
                      <span className="style-blurb">{s.blurb}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="section compact">
              <h2 className="section-title">Window ({captureMs / 1000}s)</h2>
              <div className="stepper stepper--compact">
                <button type="button" className="stepper-btn" onClick={() => markDuration(-CAPTURE_MS_STEP)}>
                  −
                </button>
                <span className="stepper-mid">{captureMs / 1000}s</span>
                <button type="button" className="stepper-btn" onClick={() => markDuration(CAPTURE_MS_STEP)}>
                  +
                </button>
              </div>
            </section>
          </fieldset>
        </div>

        {settingsLocked ? (
          <p className="left-status left-status--live">● Session live — optical pipeline locked</p>
        ) : (
          <button type="button" className="btn start-session" onClick={startSession}>
            Start session
          </button>
        )}
      </aside>

      <section ref={opticalColRef} className="col-center" aria-label="Optical input">
        <div className="col-center-header">
          <span className="tech-label">OPTICAL_CHANNEL</span>
          <span className="tech-label tech-label--dim">MONO_PREVIEW · OVERLAY_TELEMETRY</span>
        </div>
        <div className="col-center-body">
          {phase === 'capturing' ? (
            <CaptureStage
              key={captureGeneration}
              durationMs={captureMs}
              onDone={onCaptureDone}
              onAbort={abortCapture}
              onRestartSession={restartCaptureAfterObstruction}
              onProgress={setLiveSamples}
            />
          ) : phase === 'complete' ? (
            <div className="optical-placeholder optical-complete" role="status">
              <p className="optical-complete-title">
                <strong>Capture complete.</strong>
              </p>
              <p className="optical-complete-body">
                Camera released. Settings reset — configure a new run in the left panel, then start again.
              </p>
            </div>
          ) : (
            <div className="optical-placeholder">
              <pre className="optical-ascii" aria-hidden>
                {`┌─────────────────────────┐
│  AWAITING_OPTICAL_LINK   │
│  ─────────────────────   │
│  idle · no sensor frame  │
└─────────────────────────┘`}
              </pre>
              <p className="optical-hint">Press Start session to arm WASM face landmarker + webcam.</p>
            </div>
          )}
        </div>
      </section>

      <aside className="col-right" ref={rightColRef}>
        <div className="col-right-top">
          <span className="tech-label">OUTPUT_BUFFER</span>
          <span className="tech-label tech-label--dim">
            {phase === 'capturing' ? 'LIVE_RENDER' : phase === 'complete' ? 'FINAL_FRAME' : 'IDLE'}
          </span>
        </div>

        <div className="col-right-main">
          <p className="painting-explainer">
            Each frame contributes samples of expression and gaze. Those points seed a deterministic brush:
            strokes and colour weights follow interpolated intensity and motion along session time—additive
            layers build the image you see here.
          </p>

          <div ref={outputScrollAnchorRef} className="canvas-stack canvas-stack--scroll-anchor">
            <div className="canvas-panel">
              {samplesForCanvas.length > 0 ? (
                <PaintingCanvas
                  canvasRef={canvasRef}
                  width={pictureSize.w}
                  height={pictureSize.h}
                  samples={samplesForCanvas}
                  palette={canvasParams.palette}
                  feelingHex={canvasParams.feelingHex}
                  hueShift={canvasParams.hueShift}
                  styleId={canvasParams.styleId}
                />
              ) : (
                <div className="output-placeholder">
                  <code className="output-code">BUF_EMPTY</code>
                </div>
              )}
            </div>

            {phase === 'complete' ? (
              <>
                <div className="mood-note-block">
                  <label className="mood-note-label" htmlFor="mood-note">
                    Mood note <span className="mood-note-optional">(optional)</span>
                  </label>
                  <textarea
                    id="mood-note"
                    className="mood-note-input"
                    rows={3}
                    maxLength={undefined}
                    placeholder="How did this session feel? (max 40 words)"
                    value={moodNote}
                    onChange={(e) => onMoodNoteChange(e.target.value)}
                  />
                  <p className="mood-note-count" aria-live="polite">
                    {countWords(moodNote)} / {MAX_MOOD_WORDS} words
                  </p>
                </div>
                <div className="export-panel export-panel--inline">
                  <div className="btn-row export-actions">
                    <button
                      type="button"
                      className="btn primary"
                      disabled={exporting !== 'idle'}
                      onClick={() => void sharePainting()}
                    >
                      {exporting === 'share' ? 'Preparing…' : 'Share'}
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      disabled={exporting !== 'idle'}
                      onClick={() => void downloadZipBundle()}
                    >
                      {exporting === 'save' ? 'Preparing…' : 'Download'}
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </div>

          <div className="col-right-spacer" aria-hidden />
        </div>
      </aside>
    </div>
    </AppShell>
  );
}
