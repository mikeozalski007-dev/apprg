import { describe, expect, it } from "vitest";
import { decodePhoto, FACE_TOKEN_TTL_MS, isJpeg, signFaceToken, verifyFaceToken } from "../../supabase/functions/_shared/face-token";

const ID = "3f2b8c1e-5a4d-4e8b-9c1d-0a1b2c3d4e5f";

describe("face token", () => {
  it("verifies a token it signed", async () => {
    const t = await signFaceToken("secret", "rg", ID, 1_700_000_000_000);
    expect(await verifyFaceToken("secret", t, 1_700_000_000_001)).toEqual({ docType: "rg", docId: ID, expiresAt: 1_700_000_000_000 + FACE_TOKEN_TTL_MS });
  });
  it("refuses another secret, a changed document and an expired token", async () => {
    const t = await signFaceToken("secret", "cnh", ID, 1_700_000_000_000);
    expect(await verifyFaceToken("other", t, 1_700_000_000_001)).toBeNull();
    expect(await verifyFaceToken("secret", t.replace("cnh.", "rg."), 1_700_000_000_001)).toBeNull();
    expect(await verifyFaceToken("secret", t, 1_700_000_000_000 + FACE_TOKEN_TTL_MS + 1)).toBeNull();
    expect(await verifyFaceToken("secret", "lixo", 1)).toBeNull();
    expect(await verifyFaceToken("secret", undefined, 1)).toBeNull();
  });
});

describe("face photo", () => {
  it("decodes a JPEG data URL and recognises JPEG bytes", () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const url = `data:image/jpeg;base64,${btoa(String.fromCharCode(...bytes))}`;
    const out = decodePhoto(url);
    expect(out && isJpeg(out)).toBe(true);
    expect(isJpeg(new Uint8Array([1, 2, 3, 4]))).toBe(false);
    expect(decodePhoto("data:image/jpeg;base64,@@@")).toBeNull();
  });
});
