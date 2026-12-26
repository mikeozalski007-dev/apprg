// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MAX_FACE_VIDEO_BYTES, videoKind } from "../../supabase/functions/_shared/face-video";

describe("gravação do reconhecimento facial", () => {
  it("aceita WebM e MP4 pelos primeiros bytes", () => {
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]);
    const mp4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    expect(videoKind(webm)).toEqual({ ext: "webm", mime: "video/webm" });
    expect(videoKind(mp4)).toEqual({ ext: "mp4", mime: "video/mp4" });
  });
  it("recusa arquivos que não são vídeo", () => {
    expect(videoKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(videoKind(new Uint8Array([1, 2, 3]))).toBeNull();
  });
  it("limita o tamanho a 25 MB", () => {
    expect(MAX_FACE_VIDEO_BYTES).toBe(25_000_000);
  });
});
