# EmoPaint (Web)

**EmoPaint** (branded in the app; this repo is still colloquially the “emotion painter” project) is a single-page web application that runs entirely in the browser. The first time you use it in a **browser tab**, you see a **landing screen** with **privacy points**, a **disclaimer** about the scientific basis and limits of the technology, and an **I agree** control before you can open the main workspace. You then configure colours and a painting style, grant webcam access for **30–60 seconds**, and the page samples **facial expression signals** derived from your face (via Google MediaPipe). Those signals are held in memory as a short **time series**, then fed into a **deterministic generative routine** that paints onto an HTML canvas. You can download or share the resulting PNG.

This document explains the **landing gate**, **user interface**, the **capture pipeline**, how **emotion samples** are computed, and how **paintings are constructed** from those samples.

---

## Tech stack

| Piece | Role |
| --- | --- |
| **Vite** | Dev server and production build (`npm run dev`, `npm run build`). |
| **React** | UI state and layout (`src/App.tsx`, components). |
| **MediaPipe Tasks Vision** (`@mediapipe/tasks-vision`) | **Face Landmarker** model (WASM): outputs **468 facial landmarks** and **ARKit-style blendshape** scores per frame. Loaded from CDN; model binary from Google Cloud Storage. |
| **HTML Canvas 2D** | All artwork is rasterised with `Path2D`, gradients, and additive blending (`src/art/buildPainting.ts`, `src/components/PaintingCanvas.tsx`). |
| **JSZip** | Client-side **ZIP** bundles for download (`painting.png` + `mood-note.txt`) (`src/lib/zipDownload.ts`). |

---

## Site chrome & navigation

- **Header** (sticky): **EmoPaint** logo links to home (`#/`). Right-aligned links (hash routes, no extra router dependency): **What does the painting reveal?** (`#/what-painting-reveals`), **EmoWall** (`#/emowall`), **Read Me** (`#/readme`), **Privacy** (`#/privacy`).
- **Footer**: **GitHub** → [github.com/ArchiSHOTS/emopaint](https://github.com/ArchiSHOTS/emopaint).

The three-column **workspace** (settings · camera · output) sits **below** this chrome inside `AppShell` (`src/components/AppShell.tsx`).

---

## Requirements

- **Modern desktop or mobile browser** with WebAssembly and `getUserMedia`.
- **HTTPS** for camera access in production, or **`http://localhost`** during development (browsers treat localhost as a secure context for camera).
- First visit: **allow camera** when prompted. Audio is never requested.

Processing prefers **GPU** (`delegate: 'GPU'`); if that fails, the app falls back to **CPU** for the same model.

---

## Running locally

```bash
npm install
npm run dev
```

Open the URL shown in the terminal (usually `http://localhost:5173`).

```bash
npm run build    # output in dist/
npm run preview  # serve production build locally
```

---

## Landing screen

Before the main UI, `LandingScreen` (`src/components/LandingScreen.tsx`) shows:

- The product name **EmoPaint** (display type) and a one-line description.
- **Privacy** (bullet list): no server-side storage of your session, no user logins, no IP retention, and a reminder to **save images yourself** if you want a personal record or journal.
- **Science & limitations**: the app uses **computer-vision** methods as **art inputs**; it is not a clinical tool. **It must not be used for mental health diagnosis, screening, or treatment decisions.**
- An **“I have read and agree…”** checkbox and a **Start session** button (disabled until checked) that reveals the main app.

For convenience, after you agree, a flag is stored in **`sessionStorage`** (`emopaint-landing-accepted`) so a **refresh in the same tab** does not force the landing again. **A new tab** shows the landing until you agree again. Clear site data or use private browsing to see the landing anew.

---

## High-level user flow

After the landing gate, on **desktop** (wide layout), the workspace is a **single view** with **three equal-height columns** (see `src/App.tsx` and `src/App.css`). The page keeps **extra padding** top and bottom so the shell does not hug the viewport edges.

1. **Left** — session settings (feeling colour, palette, hue shift, style, window length) and **Start session**. While the camera is live, these controls are disabled. When capture finishes, settings **reset** and you can configure another run.
2. **Center** — **taller** optical column: a tech-style **monochrome** camera preview with telemetry overlay while capturing; when idle, a compact standby state. Below the video, a **centered** row shows **camera runtime** (seconds elapsed since the sampling window started, ticking until the session ends) and a compact **Abort** control. Extra **vertical space** above and below the preview is intentional.
3. **Right** — **minimal** header (`OUTPUT_BUFFER` + status); explainer text; live/final canvas; when capture **completes**, an optional **Mood note** field (max **40 words**), then **Share** (PNG) and **Download** (ZIP: `painting.png` + `mood-note.txt`). Extra vertical space below stays empty.

Below **~1100px** width, the columns **stack** in order (settings → camera → output).

### EmoWall

After each finished session, the **final canvas** is stored once in **IndexedDB** (`src/lib/emowallDb.ts`) as a **PNG blob only** — no names, timestamps, or captions in the database schema used by the UI. The **EmoWall** page (`#/emowall`) renders a **shuffled** grid of images only (empty alt text). Canvas-generated PNGs carry **no EXIF** from this app. Clearing site data removes the gallery.

### Static pages

- **Read Me** (`#/readme`) embeds this **`README.md`** as plain text (`README.md?raw`).
- **Privacy** (`#/privacy`) summarizes privacy and EmoWall storage.
- **What does the painting reveal?** (`#/what-painting-reveals`) — editorial explainer page.

---

## Interface (setup & session)

### Feeling colour

A grid of **preset swatches** (`FEELING_SWATCHES` in `src/constants.ts`). This is the anchor colour for the question *“What colour are you feeling right now?”* It is blended into the background gradient and into stroke tints so the piece feels tied to that choice.

### Palette preset

Named palettes (e.g. Aurora, Ocean Deep) are **arrays of hex colours**. The generative step picks from these colours and mixes them with your feeling colour. **Hue shift** (Cooler / Warmer) rotates every colour in the active palette in HSL space (`hexShiftHue` in `src/art/colorMath.ts`) in steps of **6°**, clamped to **±36°**. That is the main form of “custom palette” tuning without a full colour picker.

### Painting style

Four modes (`PaintingStyleId` in `src/types.ts`), each runs a **different geometry algorithm** but all use the **same** recorded samples for intensity and yaw interpolation:

| ID | Title | What it draws |
| --- | --- | --- |
| `flow` | Flow fields | Many long strands built from quadratic segments; curvature and step length follow **intensity** and **yaw** over “time” `u`. |
| `ribbons` | Ribbon weave | Same strand idea as flow but **tighter curl** and slightly different stroke weights. |
| `geometric` | Crystalline | Hundreds of **filled circles** with radius and opacity driven by sampled **intensity**. |
| `burst` | Radial flare | Rays from a **fixed centre** on the canvas (`width/2`, `height*0.53`); ray angle gets a **bias from interpolated yaw**; length and opacity follow intensity. |

### Observation window

Duration is configurable from **30s to 60s** in **5s** steps (`CAPTURE_MS_*` in `src/constants.ts`). Longer windows collect more samples (roughly one sample every **~112ms** during capture), which usually makes the interpolated intensity curve smoother.

### Begin webcam capture

In the **left column**, **Start session** arms the **embedded** face model and webcam in the **center column** (not fullscreen); samples stream into the **right-hand** canvas until the timer ends. This is distinct from the landing screen’s **Start session**, which only **enters** the workspace after you agree to the terms.

---

## Capture stage (`src/capture/CaptureStage.tsx`)

1. **Load WASM + model** — `FilesetResolver.forVisionTasks` points at the tasks-vision package on jsDelivr; the `.task` model is fetched from Google’s bucket.
2. **Open camera** — `navigator.mediaDevices.getUserMedia` with `facingMode: 'user'`, ideal 720×540, **no audio**.
3. **Video loop** — `requestAnimationFrame` drives a loop that calls `FaceLandmarker.detectForVideo(video, timestamp)` on each frame.
4. **Throttled samples** — at most one **emotion sample** every **~112ms** (to limit data volume and keep work predictable).
5. **End condition** — when elapsed time ≥ chosen duration, the stream is stopped, samples are **normalised** (see below), and the parent receives them; the **camera turns off**, the **right column** keeps the final raster with exports **immediately below** the canvas, and the **left column** resets for a new session.

While capturing, **camera runtime** in the center column counts **elapsed seconds** within the active sampling window (same clock as the countdown to completion). **Abort** stops early and returns to idle.

If the model or camera fails, an error message is shown and you can go back.

### Camera view obstructed

If the **video track ends** (common when the lens is covered or the OS stops the camera), the `<video>` fires an **error**, or **no face is detected** for about **3.2 seconds**, the pipeline stops and the UI shows **Camera View Obstructed** with **Restart Session**. That remounts capture with the same duration/settings (partial samples cleared). Normal completion still runs when the timer finishes with a stable feed.

---

## What is measured (and what is not)

### Gaze in image space (not lab-grade eye tracking)

The app estimates **2D gaze offsets** from MediaPipe **iris centres** when the landmark mesh includes iris vertices (typically **478 points**: 468 face + 10 iris). For each eye, the iris centre is compared to the eye **corner landmarks** and optional lid points so horizontal and vertical offsets map roughly to **`gazeX`** and **`gazeY`** in **[-1, 1]** (see `src/capture/gazeFromLandmarks.ts`). If irises are missing, a **weaker fallback** uses eye corners vs nose.

This is **not** clinical gaze mapping (no per-user calibration, no screen-space ray). Large head turns and calibration drift affect the signal.

**Gaze speed** is computed between successive emitted samples (~112 ms apart): Euclidean distance between `(gazeX, gazeY)` pairs, scaled into **[0, 1]**. It acts as a proxy for **saccades** or rapid fixation changes.

### Blendshapes (per frame)

MediaPipe returns **category names** and **scores** (roughly 0–1). **Smile** and **eye openness** still come from blendshapes (`src/capture/blendshapesToEmotion.ts` → `composeEmotionSample`):

- **Smile** — `mouthSmileLeft`, `mouthSmileRight`, or `mouthSmile`.
- **Eye openness** — from **`eyeBlinkLeft`** / **`eyeBlinkRight`** (`1 - blink * 1.15`, clamped).

### Landmarks (nose as head proxy)

**Yaw** and **pitch** are **heuristic** values from the **nose landmark** in normalised coordinates:

- `yaw ≈ (nose.x - 0.5) * 95`
- `pitch ≈ (nose.y - 0.52) * 85`

They capture **face-in-frame** motion, complementary to gaze offsets.

### Combined intensity

`intensity` mixes expression and **gaze activity** (span of gaze + gaze speed):

```text
gazeActivity = f(|gazeX|, |gazeY|, gazeSpeed)
intensity = min(1,
  smile*0.35 + eyeOpenness*0.24 + yawNorm*0.12 + pitchNorm*0.1 + gazeActivity*0.19)
```

(`yawNorm` / `pitchNorm` from abs yaw/pitch with fixed scales.) **Gaze contributes less to the scalar `intensity`** than expression so the canvas reacts more to **face mood**; **`gazeX` / `gazeY`** still steer **where** marks appear in `buildPaintingLayers`. The painter reads **`intensity`**, **`yaw`**, **`gazeX`**, **`gazeY`**, **`smile`**, **`eyeOpenness`**, and **`gazeSpeed`** along session time `u` via **`sampleByField`** / **`sampleEnvelope`**.

---

## Sample list and normalisation

Each recorded row is an **`EmotionSample`** (`src/types.ts`):

| Field | Meaning |
| --- | --- |
| `u` | Progress through the session when the sample was taken (pre-normalisation this tracks elapsed / duration). |
| `intensity` | Combined expression + gaze activity (see above). |
| `smile`, `eyeOpenness`, `yaw`, `pitch` | Expression and head-in-frame cues. |
| `gazeX`, `gazeY` | Iris-based horizontal / vertical gaze offsets in image space (approx. −1…1). |
| `gazeSpeed` | Change in gaze between consecutive samples (saccade proxy, 0…1). |

After capture, **`normalizeSamples`** (`src/capture/normalizeSamples.ts`) **reindexes** every sample so `u` is **evenly spaced** from **0 to 1** across the list (by array index). If somehow **no** samples were collected, it falls back to **synthetic** samples from `src/capture/simulated.ts` so the canvas still renders.

---

## How paintings are generated

Generation is **purely client-side** after capture: **`buildPaintingLayers`** in `src/art/buildPainting.ts**.

### Seeded randomness

A **numeric seed** is derived from:

- A string signature of all samples (`u`, `intensity`, `smile`, `gazeX`, `gazeY`, `gazeSpeed`),
- The palette colours,
- The feeling hex,
- The style id.

That seed feeds a **mulberry32** PRNG (`src/art/random.ts`). The **same** session inputs therefore produce the **same** brush layout and colours for a given canvas size; changing samples, palette, feeling colour, or style changes the seed and the image.

### Palette on canvas

The chosen preset palette is optionally hue-shifted, then:

- Three colours form a **linear background gradient** (diagonal across the canvas).
- Stroke and circle colours **lerp** between palette entries and the **feeling colour** at randomised blend points.

### Using the session curve

For any abstract “time” parameter `u ∈ [0,1]` along a stroke or ray, **`sampleByField`** (and **`sampleEnvelope`** for intensity) linearly interpolate stored fields between neighbouring samples.

Those signals drive:

- **Flow / ribbons** — strand **starting points** follow gaze; **curl** gets organic **turbulence**; **stroke weight** scales strongly with **smile** and **eye openness** (bold when expressive). Occasional **thick** strands add rhythm. Ribbons add **soft overlapping fills** where curls tighten.
- **Geometric** — circles still cluster under gaze, but **radius** leans on **smile** / expression; translucent **polygon shards** add crystal-like facets.
- **Burst** — **concentric rings** and soft radial glow discs sit under rays for depth; ray weight follows **smile** as well as intensity.
- **Extra motifs** — **closed Bézier “petals”** when intensity and gaze motion spike; **ripples** when gaze is slow and smile is high; **splatter dots** on strong intensity beats.
- **Detail layer** — fine strokes anchor near **gaze position**; **opacity** favours **intensity** and **smile** over raw saccade rate.

So the painting reflects **how expression and gaze evolved over the session**, not a single snapshot.

### Rendering (`drawPaintingLayers`)

1. **Background** — three-stop linear gradient (`source-over`).
2. **Watercolour washes** — large blurred ellipses (`blur` filter) in palette colours for a painterly base; extra pools bias toward **mean gaze** as a compositional anchor (not as line density).
3. **Soft fills** — translucent shards, petals, ribbon pools, burst glows (`source-over`).
4. **Additive stack** — set **`lighter`** for circles and strokes so overlaps bloom.
5. **Post-process** — **screen** composite of a blurred snapshot for mild **glow**, **multiply vignette** on the edges, then **film grain** (seeded) for warmth.

`PaintingCanvas` (`src/components/PaintingCanvas.tsx`) sets the bitmap size using **device pixel ratio** (up to 2×) so exports look sharp on retina displays.

---

## Output (after capture)

After the session completes, an optional **Mood note** (max **40 words**), then **Share** and **Download**, appear below the canvas.

- **Share** — shares a single **`image/png`** (same as before): Web Share API when available (`src/lib/exportImage.ts`), else download fallback.
- **Download** — builds a **ZIP** (`src/lib/zipDownload.ts`, **JSZip**) with one shared local timestamp: **`emopaint-YYYYMMDD-HHMM.zip`**, **`painting-YYYYMMDD-HHMM.png`**, **`mood-note-YYYYMMDD-HHMM.txt`**. The mood note field allows normal typing (spaces are not “words”; consecutive spaces collapse to one).

Nothing in this flow uploads your bundle to a server **from this repository’s code**; sharing goes through the **OS/browser share sheet** when available.

---

## Privacy and data flow

- Video frames are processed **in the browser** by MediaPipe WASM.
- Samples are **arrays in memory** passed from capture → result; there is **no** backend API in this project for storing video or face data. As stated on the landing page: **no cloud persistence** of your session for this app’s own purposes, **no accounts**, **no IP logging** by this frontend (your host or CDN may still see HTTP requests when loading static assets — deploy accordingly).
- The **model** and **WASM** runtime are loaded from **third-party CDNs** (jsDelivr; Google model hosting). Use a **Content Security Policy** and self-hosting if your deployment requires stricter control.

---

## Project layout (main paths)

```text
src/
  main.tsx                # Hash routes + App shell for static pages
  App.tsx                 # Landing gate + three-column shell; mood note + ZIP export
  App.css                 # Header/footer, grid, EmoWall, pages
  constants.ts            # Swatches, palettes, styles, timing limits
  types.ts                # EmotionSample, PaintingStyleId
  hooks/
    useHashRoute.ts       # Location hash for nav active state & routing
  components/
    AppShell.tsx          # Header + main + footer wrapper
    AppHeader.tsx         # Logo + nav links
    AppFooter.tsx         # GitHub link
    LandingScreen.tsx     # Privacy, disclaimer, agree checkbox, enter workspace
    PaintingCanvas.tsx      # Canvas element + redraw on props
  pages/
    WhatPaintingReveals.tsx
    EmoWall.tsx
    ReadmePage.tsx
    PrivacyPage.tsx
  art/
    buildPainting.ts      # Core generative geometry + canvas draw
    colorMath.ts            # Hex / HSL helpers
    random.ts               # Seed hash + mulberry32
  capture/
    CaptureStage.tsx        # Webcam + FaceLandmarker loop
    blendshapesToEmotion.ts # composeEmotionSample: blendshapes + gaze + intensity
    gazeFromLandmarks.ts    # Iris vs eye box → gazeX/Y; fallback without iris
    normalizeSamples.ts     # Even spacing of u; empty fallback
    simulated.ts            # Fallback synthetic series (includes gaze fields)
  lib/
    exportImage.ts          # PNG download + share
    zipDownload.ts          # ZIP: painting.png + mood-note.txt (JSZip)
    moodNote.ts             # Word limit helper for mood note
    emowallDb.ts            # IndexedDB blobs for EmoWall gallery
```

---

## Summary

**Landing:** **EmoPaint** title, privacy bullets, science / non-diagnosis disclaimer, **I agree** → **Start session** to open the workspace (per-tab `sessionStorage`).

**Interface (desktop):** Three **equal-height** columns — **settings** (left), **taller optical preview** (center), **painting + exports** (right). Configure feeling colour, palette (+ hue shift), style, and capture length → **Start session** (camera).

**Capture:** MediaPipe Face Landmarker outputs **blendshapes** and **landmarks**; the app derives smile, eye openness, and nose-based yaw/pitch, then stores **~9 samples per second** over your chosen window. The live raster appears in the **right** column; when time is up, the **camera stops**.

**Painting:** A **seeded** procedural routine builds **paths and circles** whose thickness, colour weighting, and motion parameters read the **interpolated intensity and yaw** along the session. The canvas uses **additive blending** for a luminous stack of strokes.

**Output:** Optional **mood note**; **Share** (PNG); **Download** (ZIP with PNG + note). **EmoWall** stores completed paintings locally only.
