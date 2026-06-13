import { describe, it, expect } from "vitest";
import { buildTree, filterByPath, photoPath, NameMaps } from "@/lib/library/tree";
import { Photo } from "@/lib/supabase/types";

const maps: NameMaps = {
  origins: new Map([["o1", "エチオピア"]]),
  scenes: new Map([["s1", "収穫"]]),
};

function photo(p: Partial<Photo>): Photo {
  return {
    id: Math.random().toString(),
    storage_path: "x.jpg",
    thumb_path: null,
    original_filename: "x.jpg",
    original_folder: null,
    output_format: "jpeg",
    file_size: 1000,
    width: 100,
    height: 100,
    taken_at: "2026-06-10T09:00:00Z",
    taken_at_from_file: false,
    camera_label: "Canon EOS R5",
    lens: null,
    origin_id: "o1",
    scene_id: "s1",
    content_hash: null,
    exif: {},
    uploaded_by: null,
    created_at: "2026-06-10T09:00:00Z",
    ...p,
  };
}

describe("photoPath", () => {
  it("5階層のラベルを返す(産地▶シーン▶日付▶カメラ▶形式)", () => {
    expect(photoPath(photo({}), maps)).toEqual([
      "エチオピア",
      "収穫",
      "2026-06-10",
      "Canon EOS R5",
      "JPEG",
    ]);
  });
  it("未設定はフォールバックラベル", () => {
    expect(photoPath(photo({ origin_id: null, scene_id: null, camera_label: null, taken_at: null }), maps)).toEqual([
      "産地未設定",
      "未分類",
      "日付不明",
      "カメラ不明",
      "JPEG",
    ]);
  });
});

describe("buildTree", () => {
  it("件数を集計しながら階層化する", () => {
    const tree = buildTree(
      [
        photo({ output_format: "jpeg" }),
        photo({ output_format: "webp" }),
        photo({ scene_id: null }),
      ],
      maps,
    );
    expect(tree).toHaveLength(1); // エチオピア
    expect(tree[0].count).toBe(3);
    const scenes = tree[0].children;
    expect(scenes.map((n) => n.label).sort()).toEqual(["収穫", "未分類"]);
    const harvest = scenes.find((n) => n.label === "収穫")!;
    expect(harvest.count).toBe(2);
    // 収穫 ▶ 日付 ▶ カメラ ▶ [JPEG, WebP]
    const formats = harvest.children[0].children[0].children;
    expect(formats.map((n) => n.label).sort()).toEqual(["JPEG", "WebP"]);
  });
});

describe("filterByPath", () => {
  const photos = [
    photo({ id: "a", output_format: "jpeg" }),
    photo({ id: "b", output_format: "webp" }),
    photo({ id: "c", scene_id: null }),
  ];
  it("空パスは全件", () => {
    expect(filterByPath(photos, maps, [])).toHaveLength(3);
  });
  it("産地で絞り込み", () => {
    expect(filterByPath(photos, maps, ["エチオピア"])).toHaveLength(3);
  });
  it("シーンで絞り込み", () => {
    expect(filterByPath(photos, maps, ["エチオピア", "収穫"]).map((p) => p.id).sort()).toEqual([
      "a",
      "b",
    ]);
  });
  it("形式まで絞り込み", () => {
    const r = filterByPath(photos, maps, ["エチオピア", "収穫", "2026-06-10", "Canon EOS R5", "WebP"]);
    expect(r.map((p) => p.id)).toEqual(["b"]);
  });
});
