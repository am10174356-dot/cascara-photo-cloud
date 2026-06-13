/**
 * photo-sorter (photo_sorter.py sanitize) からの移植。
 * フォルダ名・ファイル名に使えない文字を置換する(ZIP内パス生成で使用)。
 */
const INVALID_CHARS = /[/:\\<>|*?"\u0000-\u001f]/g;

export function sanitize(name: string): string {
  const cleaned = name
    .replace(INVALID_CHARS, "-")
    .trim()
    .replace(/^\.+|\.+$/g, "");
  return cleaned || "_";
}
