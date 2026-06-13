import { describe, it, expect } from "vitest";
import { centerCrop, fitLongEdge, scaledSize } from "@/lib/convert/geometry";
import { searchQuality } from "@/lib/convert/fitToSize";

describe("centerCrop", () => {
  it("横長画像を 1:1 に中央クロップする", () => {
    expect(centerCrop(6000, 4000, 1)).toEqual({ sx: 1000, sy: 0, sw: 4000, sh: 4000 });
  });
  it("縦長画像を 16:9 に中央クロップする", () => {
    const r = centerCrop(1080, 1920, 16 / 9);
    expect(r.sw).toBe(1080);
    expect(r.sh).toBe(Math.round(1080 / (16 / 9)));
    expect(r.sy).toBe(Math.floor((1920 - r.sh) / 2));
  });
  it("同じ比率なら全面", () => {
    expect(centerCrop(1600, 900, 16 / 9)).toEqual({ sx: 0, sy: 0, sw: 1600, sh: 900 });
  });
});

describe("fitLongEdge", () => {
  it("長辺が上限以下なら 1", () => {
    expect(fitLongEdge(1920, 1080, 2000)).toBe(1);
  });
  it("超過時は縮小率を返す", () => {
    expect(fitLongEdge(6000, 4000, 3000)).toBeCloseTo(0.5);
  });
  it("未指定なら 1", () => {
    expect(fitLongEdge(6000, 4000)).toBe(1);
    expect(fitLongEdge(6000, 4000, 0)).toBe(1);
  });
  it("拡大はしない", () => {
    expect(fitLongEdge(800, 600, 4000)).toBe(1);
  });
});

describe("scaledSize", () => {
  it("最低 1px を保証する", () => {
    expect(scaledSize(5, 3, 0.01)).toEqual({ width: 1, height: 1 });
  });
});

describe("searchQuality (品質二分探索)", () => {
  // 品質に比例したサイズの Blob を返す擬似エンコーダ
  const fakeEncoder = (bytesAtMax: number) => async (q: number) =>
    new Blob([new Uint8Array(Math.round(bytesAtMax * q))]);

  it("上限以下で最大品質を見つける", async () => {
    const result = await searchQuality(fakeEncoder(1_000_000), 600_000);
    expect(result).not.toBeNull();
    expect(result!.blob.size).toBeLessThanOrEqual(600_000);
    // 二分探索が 0.6 付近まで品質を上げていること
    expect(result!.quality).toBeGreaterThan(0.55);
  });

  it("最低品質でも超過する場合は null", async () => {
    const result = await searchQuality(fakeEncoder(10_000_000), 100_000);
    expect(result).toBeNull();
  });

  it("最大品質でも収まる場合は上限近くまで上げる", async () => {
    const result = await searchQuality(fakeEncoder(100_000), 600_000);
    expect(result!.quality).toBeGreaterThan(0.9);
  });
});
