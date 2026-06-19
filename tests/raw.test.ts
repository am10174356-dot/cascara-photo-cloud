import { describe, it, expect } from "vitest";
import { isRaw, findJpegSegments, extractRawPreviews } from "@/lib/convert/raw";

describe("isRaw", () => {
  it("主要なRAW拡張子を判定する", () => {
    expect(isRaw("IMG_1234.CR2")).toBe(true);
    expect(isRaw("photo.cr3")).toBe(true);
    expect(isRaw("a.NEF")).toBe(true);
    expect(isRaw("b.arw")).toBe(true);
    expect(isRaw("c.dng")).toBe(true);
    expect(isRaw("d.RAF")).toBe(true);
  });
  it("画像/PDFはRAWではない", () => {
    expect(isRaw("a.jpg")).toBe(false);
    expect(isRaw("a.pdf")).toBe(false);
    expect(isRaw("a.png")).toBe(false);
  });
});

// 0xFFD8 ... 0xFFD9 の擬似JPEGを埋め込んだバッファを作る
function buildFakeRaw(): Uint8Array {
  const small = [0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]; // 小さいJPEG(サムネ相当)
  const big = [0xff, 0xd8, ...new Array(50).fill(0x41), 0xff, 0xd9]; // 大きいJPEG(プレビュー相当)
  return new Uint8Array([0x49, 0x49, 0x2a, 0, ...small, 9, 9, 9, ...big, 0, 0]);
}

describe("findJpegSegments", () => {
  it("複数のJPEGセグメントを検出する", () => {
    const segs = findJpegSegments(buildFakeRaw());
    expect(segs.length).toBe(2);
  });
  it("JPEGが無ければ空", () => {
    expect(findJpegSegments(new Uint8Array([1, 2, 3, 4]))).toHaveLength(0);
  });
});

describe("extractRawPreviews", () => {
  it("大きいプレビューを先頭(最大)で返す", () => {
    const buf = buildFakeRaw();
    const previews = extractRawPreviews(buf.buffer);
    expect(previews.length).toBe(2);
    // 大きい方が先頭
    expect(previews[0].size).toBeGreaterThan(previews[1].size);
    expect(previews[0].type).toBe("image/jpeg");
  });
});
