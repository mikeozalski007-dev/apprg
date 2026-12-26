// Loads the on-device face detector (MediaPipe). The model and the engine are served by the app itself,
// so nothing is sent to a third party and the first use does not depend on an outside server.
import modelAsset from "@/assets/face/face_landmarker.task.asset.json";
import wasmLoaderAsset from "@/assets/face/vision_wasm_internal.js.asset.json";
import wasmBinaryAsset from "@/assets/face/vision_wasm_internal.wasm.asset.json";
import type { Pt } from "@/lib/face-pose";

export interface FaceReading {
  faces: Pt[][];
  blink: { left: number; right: number } | null;
}

export interface FaceDetector {
  detect(video: HTMLVideoElement, timestampMs: number): FaceReading;
  close(): void;
}

let pending: Promise<FaceDetector> | null = null;

async function create(delegate: "GPU" | "CPU"): Promise<FaceDetector> {
  const { FaceLandmarker } = await import("@mediapipe/tasks-vision");
  const landmarker = await FaceLandmarker.createFromOptions(
    { wasmLoaderPath: wasmLoaderAsset.url, wasmBinaryPath: wasmBinaryAsset.url },
    {
      baseOptions: { modelAssetPath: modelAsset.url, delegate },
      runningMode: "VIDEO",
      numFaces: 2,
      outputFaceBlendshapes: true,
    },
  );
  return {
    detect(video, timestampMs) {
      const result = landmarker.detectForVideo(video, timestampMs);
      const faces = result.faceLandmarks.map((l) => l.map((p) => ({ x: p.x, y: p.y })));
      const cats = result.faceBlendshapes?.[0]?.categories;
      const score = (name: string) => cats?.find((c) => c.categoryName === name)?.score;
      const left = score("eyeBlinkLeft");
      const right = score("eyeBlinkRight");
      return { faces, blink: left !== undefined && right !== undefined ? { left, right } : null };
    },
    close() {
      landmarker.close();
      pending = null;
    },
  };
}

/** Starts loading in the background; call it early (tips screen) so the camera screen opens ready. */
export function loadFaceDetector(): Promise<FaceDetector> {
  if (!pending) {
    pending = create("GPU").catch(() => create("CPU"));
    pending.catch(() => { pending = null; });
  }
  return pending;
}
