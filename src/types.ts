export type PaintingStyleId = 'flow' | 'geometric' | 'ribbons' | 'burst';

export interface EmotionSample {
  /** Normalized elapsed position in capture window (0–1). */
  u: number;
  /** Aggregate expression + gaze energy that steers pigment intensity (0–1). */
  intensity: number;
  smile: number;
  eyeOpenness: number;
  yaw: number;
  pitch: number;
  /**
   * Horizontal gaze offset in normalized face space, roughly −1 (look left in image) … +1 (look right).
   * Derived from iris position vs eye box when irises are present in the landmark model.
   */
  gazeX: number;
  /**
   * Vertical gaze offset, roughly −1 … +1 (mapped from iris vs eye center).
   */
  gazeY: number;
  /**
   * Magnitude of gaze shift since the previous emitted sample — proxy for saccade / fixation change (0–1 scaled).
   */
  gazeSpeed: number;
}
