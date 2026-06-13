/**
 * photo-sorter (photo_sorter.py SCENE_KEYWORDS / suggest_scene) からの移植。
 * フォルダ名・ファイル名に含まれるキーワードからシーンを提案する。
 */

export const DEFAULT_SCENE_KEYWORDS: Record<string, string[]> = {
  収穫: ["収穫", "harvest", "picking"],
  集荷: ["集荷", "collect", "receiving"],
  精製: ["精製", "washing", "pulp", "ferment", "process", "mill"],
  乾燥: ["乾燥", "drying", "dry"],
  選別: ["選別", "sorting", "grading", "handpick"],
  出荷: ["出荷", "shipping", "export", "bagging"],
  カスカラ: ["カスカラ", "cascara", "husk"],
  コーヒー豆: ["コーヒー豆", "bean", "parchment", "greenbean"],
  農園風景: ["風景", "農園", "landscape", "scenery"],
};

export function suggestScene(
  relPath: string,
  keywords: Record<string, string[]> = DEFAULT_SCENE_KEYWORDS,
): string | null {
  const p = relPath.toLowerCase();
  for (const [scene, words] of Object.entries(keywords)) {
    for (const w of words) {
      if (p.includes(w.toLowerCase())) return scene;
    }
  }
  return null;
}
