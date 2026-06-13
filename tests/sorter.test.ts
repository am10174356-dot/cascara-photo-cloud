import { describe, it, expect } from "vitest";
import { suggestScene } from "@/lib/sorter/suggestScene";
import { cameraLabel } from "@/lib/sorter/cameraLabel";
import { sanitize } from "@/lib/sorter/sanitize";

describe("suggestScene (photo_sorter.py suggest_scene 互換)", () => {
  it("日本語キーワードで提案する", () => {
    expect(suggestScene("2026-01/収穫作業/IMG_0001.JPG")).toBe("収穫");
    expect(suggestScene("乾燥工程/DSC001.jpg")).toBe("乾燥");
  });
  it("英語キーワードは大文字小文字を無視する", () => {
    expect(suggestScene("Drying_Bed/IMG.jpg")).toBe("乾燥");
    expect(suggestScene("HARVEST2026/a.heic")).toBe("収穫");
    expect(suggestScene("cascara_sample.jpg")).toBe("カスカラ");
  });
  it("該当なしは null", () => {
    expect(suggestScene("IMG_0001.JPG")).toBeNull();
  });
  it("カスタムキーワード辞書を使える", () => {
    expect(suggestScene("test_roasting.jpg", { 焙煎: ["roasting"] })).toBe("焙煎");
  });
});

describe("cameraLabel (photo_sorter.py camera_label 互換)", () => {
  it("model が make で始まらなければ結合する", () => {
    expect(cameraLabel("SONY", "ILCE-7M4")).toBe("SONY ILCE-7M4");
  });
  it("model が make で始まれば model のみ", () => {
    expect(cameraLabel("Canon", "Canon EOS R5")).toBe("Canon EOS R5");
  });
  it("make の最初の単語で比較する", () => {
    expect(cameraLabel("NIKON CORPORATION", "NIKON Z 8")).toBe("NIKON Z 8");
  });
  it("model が無ければ null", () => {
    expect(cameraLabel("SONY", "")).toBeNull();
    expect(cameraLabel(null, null)).toBeNull();
  });
});

describe("sanitize (photo_sorter.py sanitize 互換)", () => {
  it("使用不可文字を - に置換する", () => {
    expect(sanitize("a/b:c|d")).toBe("a-b-c-d");
    expect(sanitize('x<y>z*?"')).toBe("x-y-z---");
  });
  it("前後の空白とドットを除去する", () => {
    expect(sanitize(" name. ")).toBe("name");
    expect(sanitize("...")).toBe("_");
  });
  it("空文字は _ になる", () => {
    expect(sanitize("")).toBe("_");
  });
  it("日本語はそのまま", () => {
    expect(sanitize("サンプル産地/2024")).toBe("サンプル産地-2024");
  });
});
