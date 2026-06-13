/**
 * photo-sorter (photo_sorter.py camera_label) からの移植。
 * Make と Model を重複なく結合したカメラ名を返す。
 */
export function cameraLabel(
  make?: string | null,
  model?: string | null,
): string | null {
  const mk = (make ?? "").trim();
  const md = (model ?? "").trim();
  if (!md) return null;
  if (mk && !md.toLowerCase().startsWith(mk.split(/\s+/)[0].toLowerCase())) {
    return `${mk} ${md}`;
  }
  return md;
}

export const UNKNOWN_CAMERA = "カメラ不明";
export const UNSET_SCENE = "未分類";
