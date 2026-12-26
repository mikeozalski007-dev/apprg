import { describe, expect, it } from "vitest";
import { evaluateFaces, ovalFor, StillnessTracker, STILL_MS, type Pt, type ViewMap } from "@/lib/face-pose";

const map: ViewMap = { videoWidth: 640, videoHeight: 480, viewWidth: 400, viewHeight: 800, mirrored: true };
const oval = ovalFor(map.viewWidth, map.viewHeight);

/** Builds 478 landmarks around a face whose centre is `center` (screen px) and height is `h` (screen px). */
function face(opts: { cx?: number; cy?: number; h?: number; noseShift?: number; roll?: number } = {}): Pt[] {
  const scale = Math.max(map.viewWidth / map.videoWidth, map.viewHeight / map.videoHeight);
  const offX = (map.viewWidth - map.videoWidth * scale) / 2;
  const offY = (map.viewHeight - map.videoHeight * scale) / 2;
  const cx = opts.cx ?? oval.cx;
  const cy = opts.cy ?? oval.cy;
  const h = opts.h ?? oval.ry * 2 * 0.75;
  const w = h * 0.8;
  // screen -> normalised video coordinates (mirrored)
  const norm = (x: number, y: number): Pt => ({ x: (map.viewWidth - x - offX) / (map.videoWidth * scale), y: (y - offY) / (map.videoHeight * scale) });
  const lm: Pt[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  lm[10] = norm(cx, cy - h / 2);
  lm[152] = norm(cx, cy + h / 2);
  lm[234] = norm(cx - w / 2, cy);
  lm[454] = norm(cx + w / 2, cy);
  lm[1] = norm(cx + (opts.noseShift ?? 0) * w, cy + h * 0.1);
  const r = ((opts.roll ?? 0) * Math.PI) / 180;
  lm[33] = norm(cx - (w / 2) * Math.cos(r), cy - h * 0.1 - (w / 2) * Math.sin(r));
  lm[263] = norm(cx + (w / 2) * Math.cos(r), cy - h * 0.1 + (w / 2) * Math.sin(r));
  return lm;
}

const open = { left: 0.05, right: 0.05 };

describe("evaluateFaces", () => {
  it("accepts a centred, straight face with open eyes", () => {
    expect(evaluateFaces([face()], open, oval, map)).toMatchObject({ ok: true, hint: "ok" });
  });
  it("asks to move when the face is off to one side", () => {
    expect(evaluateFaces([face({ cx: oval.cx - oval.rx * 0.6 })], open, oval, map).hint).toBe("move-right");
    expect(evaluateFaces([face({ cx: oval.cx + oval.rx * 0.6 })], open, oval, map).hint).toBe("move-left");
  });
  it("asks to come closer or go back", () => {
    expect(evaluateFaces([face({ h: oval.ry * 2 * 0.3 })], open, oval, map).hint).toBe("too-far");
    expect(evaluateFaces([face({ h: oval.ry * 2 * 1.1 })], open, oval, map).hint).toBe("too-close");
  });
  it("rejects a head turned to the side", () => {
    expect(evaluateFaces([face({ noseShift: 0.3 })], open, oval, map).hint).toBe("look-straight");
  });
  it("rejects a tilted head", () => {
    expect(evaluateFaces([face({ roll: 25 })], open, oval, map).hint).toBe("tilt");
  });
  it("rejects closed eyes", () => {
    expect(evaluateFaces([face()], { left: 0.9, right: 0.8 }, oval, map).hint).toBe("eyes");
  });
  it("needs exactly one face", () => {
    expect(evaluateFaces([], null, oval, map).hint).toBe("no-face");
    expect(evaluateFaces([face(), face()], open, oval, map).hint).toBe("multiple");
  });
});

describe("StillnessTracker", () => {
  const good = { ok: true, hint: "ok" as const, center: { x: 200, y: 340 } };
  it("reaches 1 only after the face stays still long enough", () => {
    const t = new StillnessTracker(10);
    expect(t.update(good, 1000)).toBe(0);
    expect(t.update(good, 1000 + STILL_MS / 2)).toBeCloseTo(0.5, 1);
    expect(t.update(good, 1000 + STILL_MS)).toBe(1);
  });
  it("starts over when the face moves or is lost", () => {
    const t = new StillnessTracker(10);
    t.update(good, 0);
    t.update(good, 800);
    expect(t.update({ ...good, center: { x: 260, y: 340 } }, 900)).toBe(0);
    t.update(good, 1000);
    expect(t.update({ ok: false, hint: "eyes", center: good.center }, 1200)).toBe(0);
    expect(t.update(good, 1300)).toBe(0);
  });
});
