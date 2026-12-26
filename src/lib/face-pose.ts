// Decides whether a detected face is well placed for the facial recognition photo.
// Pure functions (no DOM, no MediaPipe import), so they can be unit tested.

export interface Pt { x: number; y: number }

export interface Oval { cx: number; cy: number; rx: number; ry: number }

/** Maps normalised video coordinates to the screen where the video is shown "cover" and mirrored. */
export interface ViewMap {
  videoWidth: number;
  videoHeight: number;
  viewWidth: number;
  viewHeight: number;
  mirrored: boolean;
}

export type FaceHint =
  | "ok" | "no-face" | "multiple" | "too-far" | "too-close"
  | "move-left" | "move-right" | "move-up" | "move-down"
  | "look-straight" | "tilt" | "eyes";

export const HINT_TEXT: Record<FaceHint, string> = {
  ok: "Perfeito! Fique parado...",
  "no-face": "Posicione seu rosto dentro da área indicada",
  multiple: "Apenas uma pessoa deve aparecer na imagem",
  "too-far": "Aproxime o rosto da câmera",
  "too-close": "Afaste um pouco o rosto da câmera",
  "move-left": "Mova o rosto um pouco para a esquerda",
  "move-right": "Mova o rosto um pouco para a direita",
  "move-up": "Mova o rosto um pouco para cima",
  "move-down": "Mova o rosto um pouco para baixo",
  "look-straight": "Olhe de frente para a câmera",
  tilt: "Mantenha a cabeça reta",
  eyes: "Mantenha os olhos bem abertos",
};

export interface FaceCheck {
  ok: boolean;
  hint: FaceHint;
  /** Centre of the face on the screen, in pixels. */
  center: Pt | null;
}

// MediaPipe face mesh landmark indexes.
const NOSE_TIP = 1;
const FOREHEAD = 10;
const CHIN = 152;
const LEFT_CHEEK = 234;
const RIGHT_CHEEK = 454;
const EYE_OUTER_A = 33;
const EYE_OUTER_B = 263;

export function ovalFor(viewWidth: number, viewHeight: number): Oval {
  const rx = Math.min(viewWidth * 0.36, viewHeight * 0.25);
  return { cx: viewWidth / 2, cy: viewHeight * 0.43, rx, ry: rx * 1.32 };
}

export function toView(p: Pt, m: ViewMap): Pt {
  const scale = Math.max(m.viewWidth / m.videoWidth, m.viewHeight / m.videoHeight);
  const offX = (m.viewWidth - m.videoWidth * scale) / 2;
  const offY = (m.viewHeight - m.videoHeight * scale) / 2;
  const x = p.x * m.videoWidth * scale + offX;
  return { x: m.mirrored ? m.viewWidth - x : x, y: p.y * m.videoHeight * scale + offY };
}

export const THRESHOLDS = {
  /** Face height (forehead to chin) compared with the oval height. */
  minSize: 0.55,
  maxSize: 0.9,
  /** Allowed distance of the face centre from the oval centre, as a share of the oval radius. */
  maxOffsetX: 0.3,
  maxOffsetY: 0.24,
  /** Nose position between the cheeks: 0.5 is straight on. */
  yawMin: 0.4,
  yawMax: 0.6,
  /** Nose position between forehead and chin. */
  pitchMin: 0.45,
  pitchMax: 0.72,
  maxRollDegrees: 12,
  /** Eye blink score above this means the eye is closed. */
  maxBlink: 0.45,
};

/**
 * @param faces landmarks of each detected face (normalised to the video frame)
 * @param blink eye blink scores of the first face, when available
 */
export function evaluateFaces(
  faces: Pt[][],
  blink: { left: number; right: number } | null,
  oval: Oval,
  map: ViewMap,
): FaceCheck {
  if (faces.length === 0) return { ok: false, hint: "no-face", center: null };
  if (faces.length > 1) return { ok: false, hint: "multiple", center: null };

  const lm = faces[0];
  const at = (i: number) => toView(lm[i], map);
  const forehead = at(FOREHEAD);
  const chin = at(CHIN);
  const leftCheek = at(LEFT_CHEEK);
  const rightCheek = at(RIGHT_CHEEK);
  const center: Pt = {
    x: (leftCheek.x + rightCheek.x) / 2,
    y: (forehead.y + chin.y) / 2,
  };
  const fail = (hint: FaceHint): FaceCheck => ({ ok: false, hint, center });

  const faceHeight = Math.abs(chin.y - forehead.y);
  const size = faceHeight / (oval.ry * 2);
  if (size < THRESHOLDS.minSize) return fail("too-far");
  if (size > THRESHOLDS.maxSize) return fail("too-close");

  const dx = (center.x - oval.cx) / oval.rx;
  const dy = (center.y - oval.cy) / oval.ry;
  if (dx < -THRESHOLDS.maxOffsetX) return fail("move-right");
  if (dx > THRESHOLDS.maxOffsetX) return fail("move-left");
  if (dy < -THRESHOLDS.maxOffsetY) return fail("move-down");
  if (dy > THRESHOLDS.maxOffsetY) return fail("move-up");

  const nose = at(NOSE_TIP);
  const cheekSpan = Math.abs(rightCheek.x - leftCheek.x) || 1;
  const yaw = Math.abs(nose.x - Math.min(leftCheek.x, rightCheek.x)) / cheekSpan;
  if (yaw < THRESHOLDS.yawMin || yaw > THRESHOLDS.yawMax) return fail("look-straight");

  const faceSpan = Math.abs(chin.y - forehead.y) || 1;
  const pitch = (nose.y - Math.min(forehead.y, chin.y)) / faceSpan;
  if (pitch < THRESHOLDS.pitchMin || pitch > THRESHOLDS.pitchMax) return fail("look-straight");

  const a = at(EYE_OUTER_A);
  const b = at(EYE_OUTER_B);
  const roll = Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
  const rollFromFlat = Math.min(roll, 180 - roll);
  if (rollFromFlat > THRESHOLDS.maxRollDegrees) return fail("tilt");

  if (blink && (blink.left > THRESHOLDS.maxBlink || blink.right > THRESHOLDS.maxBlink)) return fail("eyes");

  return { ok: true, hint: "ok", center };
}

export const STILL_MS = 1100;

/** Counts how long the face has been well placed and still; progress 1 means "take the photo". */
export class StillnessTracker {
  private since: number | null = null;
  private last: Pt | null = null;

  /** @param maxMove largest centre movement, in pixels, between two checks that still counts as still */
  constructor(private readonly maxMove: number) {}

  reset() {
    this.since = null;
    this.last = null;
  }

  update(check: FaceCheck, now: number): number {
    if (!check.ok || !check.center) {
      this.reset();
      return 0;
    }
    if (this.last) {
      const moved = Math.hypot(check.center.x - this.last.x, check.center.y - this.last.y);
      if (moved > this.maxMove) this.since = null;
    }
    this.last = check.center;
    if (this.since === null) this.since = now;
    return Math.min(1, (now - this.since) / STILL_MS);
  }
}
