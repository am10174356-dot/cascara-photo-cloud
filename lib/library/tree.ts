import { Photo } from "@/lib/supabase/types";
import { FORMAT_LABELS } from "@/lib/convert/types";
import { UNKNOWN_CAMERA, UNSET_SCENE } from "@/lib/sorter/cameraLabel";

/** 仕分け階層: 産地 ▶ シーン ▶ 撮影日 ▶ カメラ ▶ 形式 */
export const LEVELS = ["origin", "scene", "date", "camera", "format"] as const;
export type Level = (typeof LEVELS)[number];

export interface TreeNode {
  key: string; // この階層のラベル値
  label: string; // 表示名
  level: Level;
  count: number;
  children: TreeNode[];
  /** 末端(format)ノードのみ: 該当する写真ID群を辿るためのパス */
  path: string[];
}

export interface NameMaps {
  origins: Map<string, string>; // id → name
  scenes: Map<string, string>;
}

const UNSET_ORIGIN = "産地未設定";

/** 写真1枚の各階層のラベルを返す */
export function photoPath(photo: Photo, maps: NameMaps): string[] {
  const origin = photo.origin_id ? maps.origins.get(photo.origin_id) ?? UNSET_ORIGIN : UNSET_ORIGIN;
  const scene = photo.scene_id ? maps.scenes.get(photo.scene_id) ?? UNSET_SCENE : UNSET_SCENE;
  const date = photo.taken_at ? photo.taken_at.slice(0, 10) : "日付不明";
  const camera = photo.camera_label ?? UNKNOWN_CAMERA;
  const format = FORMAT_LABELS[photo.output_format];
  return [origin, scene, date, camera, format];
}

/** 写真配列から仮想フォルダツリーを構築 */
export function buildTree(photos: Photo[], maps: NameMaps): TreeNode[] {
  const roots: TreeNode[] = [];
  const findOrAdd = (
    siblings: TreeNode[],
    key: string,
    level: Level,
    path: string[],
  ): TreeNode => {
    let node = siblings.find((n) => n.key === key);
    if (!node) {
      node = { key, label: key, level, count: 0, children: [], path };
      siblings.push(node);
    }
    return node;
  };

  for (const photo of photos) {
    const labels = photoPath(photo, maps);
    let level = roots;
    const acc: string[] = [];
    labels.forEach((label, i) => {
      acc.push(label);
      const node = findOrAdd(level, label, LEVELS[i], [...acc]);
      node.count++;
      level = node.children;
    });
  }
  sortTree(roots);
  return roots;
}

function sortTree(nodes: TreeNode[]) {
  nodes.sort((a, b) => {
    // 撮影日は新しい順、それ以外は名前順
    if (a.level === "date") return b.key.localeCompare(a.key);
    return a.label.localeCompare(b.label, "ja");
  });
  nodes.forEach((n) => sortTree(n.children));
}

/** 選択パス(前方一致)に該当する写真を返す。空パスなら全件 */
export function filterByPath(photos: Photo[], maps: NameMaps, path: string[]): Photo[] {
  if (path.length === 0) return photos;
  return photos.filter((photo) => {
    const labels = photoPath(photo, maps);
    return path.every((p, i) => labels[i] === p);
  });
}

/** ZIP エクスポート時のフォルダパス(末端を除いた4階層 + ファイル名) */
export function exportFolder(photo: Photo, maps: NameMaps): string {
  return photoPath(photo, maps).join("/");
}
