// Recording of the face recognition (camera opened -> photo taken). Pure module, unit tested.

export const MAX_FACE_VIDEO_BYTES = 25_000_000;

export interface VideoKind { ext: "mp4" | "webm"; mime: "video/mp4" | "video/webm" }

/** Recognises the recording by its first bytes; null when it is neither MP4 nor WebM. */
export function videoKind(bytes: Uint8Array): VideoKind | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return { ext: "webm", mime: "video/webm" };
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return { ext: "mp4", mime: "video/mp4" };
  return null;
}
