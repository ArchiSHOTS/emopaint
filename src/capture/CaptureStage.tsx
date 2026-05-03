import { useEffect, useRef, useState } from 'react';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { EmotionSample } from '../types';
import { composeEmotionSample } from './blendshapesToEmotion';
import { normalizeSamples } from './normalizeSamples';

/** No face lock for this long → treat as obstructed view (lens covered, etc.). */
const NO_FACE_OBSTRUCTION_MS = 3200;

export type CaptureHudLive = {
  remainingMs: number;
  bufferFrames: number;
  facePresent: boolean;
  intensity: number | null;
  gazeX: number | null;
  gazeY: number | null;
  gazeSpeed: number | null;
};

type Props = {
  durationMs: number;
  onDone: (samples: EmotionSample[]) => void;
  onAbort: () => void;
  onRestartSession: () => void;
  onProgress?: (samples: EmotionSample[]) => void;
  onHudUpdate?: (hud: CaptureHudLive) => void;
};

async function createLandmarker(): Promise<FaceLandmarker> {
  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm'
  );
  const modelUrl =
    'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

  try {
    return await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: modelUrl,
        delegate: 'GPU',
      },
      outputFaceBlendshapes: true,
      runningMode: 'VIDEO',
      numFaces: 1,
    });
  } catch {
    return await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: modelUrl,
        delegate: 'CPU',
      },
      outputFaceBlendshapes: true,
      runningMode: 'VIDEO',
      numFaces: 1,
    });
  }
}

export function CaptureStage({
  durationMs,
  onDone,
  onAbort,
  onRestartSession,
  onProgress,
  onHudUpdate,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const startRef = useRef(0);
  const samplesRef = useRef<EmotionSample[]>([]);
  const lastEmit = useRef(0);
  const rafRef = useRef(0);
  const finishedRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onHudUpdateRef = useRef(onHudUpdate);
  onHudUpdateRef.current = onHudUpdate;
  const prevGazeRef = useRef<{ x: number; y: number } | null>(null);
  const lastHudEmit = useRef(0);
  const noFaceSinceRef = useRef<number | null>(null);

  const [remainingMs, setRemainingMs] = useState(durationMs);
  const [hint, setHint] = useState('Loading face model…');
  const [error, setError] = useState<string | null>(null);
  const [obstructed, setObstructed] = useState(false);
  const [liveHud, setLiveHud] = useState<CaptureHudLive | null>(null);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;

    finishedRef.current = false;
    samplesRef.current = [];
    lastEmit.current = 0;
    prevGazeRef.current = null;
    noFaceSinceRef.current = null;
    setRemainingMs(durationMs);
    setLiveHud(null);
    setObstructed(false);

    const stopPipeline = () => {
      finishedRef.current = true;
      cancelAnimationFrame(rafRef.current);
      stream?.getTracks().forEach((t) => t.stop());
      const vid = videoRef.current;
      if (vid) vid.srcObject = null;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };

    const triggerObstruction = () => {
      if (cancelled || finishedRef.current) return;
      stopPipeline();
      setObstructed(true);
    };

    (async () => {
      try {
        setHint('Loading face model…');
        const marker = await createLandmarker();
        if (cancelled) {
          marker.close();
          return;
        }
        landmarkerRef.current = marker;

        setHint('Starting camera…');
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 720 },
            height: { ideal: 540 },
          },
          audio: false,
        });
        stream.getVideoTracks().forEach((track) => {
          track.addEventListener('ended', () => {
            if (!cancelled && !finishedRef.current) triggerObstruction();
          });
        });

        const video = videoRef.current;
        if (!video || cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          marker.close();
          return;
        }

        video.addEventListener(
          'error',
          () => {
            if (!cancelled && !finishedRef.current) triggerObstruction();
          },
          { once: true }
        );

        video.srcObject = stream;
        await video.play();
        startRef.current = performance.now();
        setHint('');
        onProgressRef.current?.([]);
        lastHudEmit.current = performance.now();

        const tick = (now: number) => {
          if (cancelled || finishedRef.current) return;

          const lmInst = landmarkerRef.current;
          const vid = videoRef.current;
          if (!lmInst || !vid || vid.readyState < 2) {
            rafRef.current = requestAnimationFrame(tick);
            return;
          }

          const elapsed = now - startRef.current;
          const rem = Math.max(0, durationMs - elapsed);
          setRemainingMs(rem);

          if (elapsed >= durationMs) {
            finishedRef.current = true;
            cancelAnimationFrame(rafRef.current);
            stream?.getTracks().forEach((t) => t.stop());
            vid.srcObject = null;
            const normalized = normalizeSamples(samplesRef.current);
            onProgressRef.current?.(normalized);
            onDoneRef.current(normalized);
            return;
          }

          const result = lmInst.detectForVideo(vid, now);
          const lmks = result.faceLandmarks?.[0];
          const blend = result.faceBlendshapes?.[0]?.categories;
          const facePresent = Boolean(lmks && lmks.length > 0);

          if (facePresent) {
            noFaceSinceRef.current = null;
          } else if (noFaceSinceRef.current === null) {
            noFaceSinceRef.current = now;
          } else if (now - noFaceSinceRef.current >= NO_FACE_OBSTRUCTION_MS) {
            triggerObstruction();
            return;
          }

          if (now - lastEmit.current >= 112) {
            lastEmit.current = now;
            const u = Math.min(1, elapsed / durationMs);
            const metrics = composeEmotionSample(lmks, blend, prevGazeRef.current);
            prevGazeRef.current = { x: metrics.gazeX, y: metrics.gazeY };
            samplesRef.current.push({ u, ...metrics });
            onProgressRef.current?.([...samplesRef.current]);
          }

          if (now - lastHudEmit.current >= 90) {
            lastHudEmit.current = now;
            let intensity: number | null = null;
            let gazeX: number | null = null;
            let gazeY: number | null = null;
            let gazeSpeed: number | null = null;
            if (facePresent) {
              const m = composeEmotionSample(lmks, blend, prevGazeRef.current);
              intensity = m.intensity;
              gazeX = m.gazeX;
              gazeY = m.gazeY;
              gazeSpeed = m.gazeSpeed;
            }
            const payload: CaptureHudLive = {
              remainingMs: rem,
              bufferFrames: samplesRef.current.length,
              facePresent,
              intensity,
              gazeX,
              gazeY,
              gazeSpeed,
            };
            setLiveHud(payload);
            onHudUpdateRef.current?.(payload);
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error
              ? e.message
              : 'Camera or model failed. Use HTTPS (or localhost) and allow camera access.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      finishedRef.current = true;
      cancelAnimationFrame(rafRef.current);
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, [durationMs]);

  const elapsedMs = Math.max(0, durationMs - remainingMs);
  const elapsedSec = elapsedMs / 1000;

  if (error) {
    return (
      <div className="capture-embed capture-embed--error">
        <div className="capture-panel">
          <p className="capture-error">{error}</p>
          <button type="button" className="btn ghost capture-stop" onClick={onAbort}>
            Dismiss
          </button>
        </div>
      </div>
    );
  }

  if (obstructed) {
    return (
      <div className="capture-embed capture-embed--obstructed">
        <div className="capture-obstructed-panel">
          <p className="capture-obstructed-title">Camera View Obstructed</p>
          <p className="capture-obstructed-hint">
            The sensor lost the face feed — lens covered, stream ended, or prolonged occlusion.
          </p>
          <button type="button" className="btn start-session capture-restart-btn" onClick={onRestartSession}>
            Restart Session
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="capture-embed">
      <div className="capture-video-wrap">
        <video ref={videoRef} className="capture-video capture-video--bw" playsInline muted autoPlay />
        <div className="tech-scanlines" aria-hidden />
        <div className="tech-hud">
          <div className="tech-hud-row tech-hud-row--green">
            <span className="tech-tag">MP_FACE_LM</span>
            <span className="tech-val">WASM · VIDEO · GPU_PREF</span>
          </div>
          <div className="tech-hud-row tech-hud-row--red">
            <span className="tech-tag">T_MINUS</span>
            <span className="tech-val tech-val--mono">{(Math.max(0, remainingMs) / 1000).toFixed(2)} s</span>
          </div>
          <div className="tech-hud-row tech-hud-row--dim">
            <span className="tech-tag">INSTRUCT</span>
            <span className="tech-val">Neutral lighting · fill frame · scan iris landmarks</span>
          </div>
          {hint ? (
            <div className="tech-hud-row tech-hud-row--amber">
              <span className="tech-tag">SYS</span>
              <span className="tech-val">{hint}</span>
            </div>
          ) : null}
          {liveHud ? (
            <>
              <div
                className={`tech-hud-row ${liveHud.facePresent ? 'tech-hud-row--green' : 'tech-hud-row--red'}`}
              >
                <span className="tech-tag">FACE_LOCK</span>
                <span className="tech-val">{liveHud.facePresent ? 'TRACK_OK' : 'NO_SIGNAL'}</span>
              </div>
              <div className="tech-hud-row tech-hud-row--green">
                <span className="tech-tag">BUF</span>
                <span className="tech-val tech-val--mono">
                  {String(liveHud.bufferFrames).padStart(4, '0')} frames · IRIS_STREAM
                </span>
              </div>
              {liveHud.intensity != null ? (
                <div className="tech-hud-row tech-hud-row--green">
                  <span className="tech-tag">INTENSITY</span>
                  <span className="tech-val tech-val--mono">
                    {(liveHud.intensity * 100).toFixed(1)}% · AGG_FIELD
                  </span>
                </div>
              ) : null}
              {liveHud.gazeX != null && liveHud.gazeY != null ? (
                <div className="tech-hud-row tech-hud-row--dim">
                  <span className="tech-tag">GAZE_XY</span>
                  <span className="tech-val tech-val--mono">
                    {liveHud.gazeX.toFixed(2)} · {liveHud.gazeY.toFixed(2)}
                  </span>
                </div>
              ) : null}
              {liveHud.gazeSpeed != null ? (
                <div className={`tech-hud-row ${liveHud.gazeSpeed > 0.35 ? 'tech-hud-row--red' : 'tech-hud-row--dim'}`}>
                  <span className="tech-tag">SACCADE</span>
                  <span className="tech-val tech-val--mono">{(liveHud.gazeSpeed * 100).toFixed(0)}% vel</span>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
      <div className="capture-controls">
        <p className="capture-elapsed" aria-live="polite">
          <span className="capture-elapsed-label">Camera runtime</span>
          <span className="capture-elapsed-val">{elapsedSec.toFixed(1)} s</span>
        </p>
        <button type="button" className="btn ghost btn-abort-sm" onClick={onAbort}>
          Abort
        </button>
      </div>
    </div>
  );
}
