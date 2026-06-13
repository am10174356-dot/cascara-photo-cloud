"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useConfig } from "@/lib/library/useConfig";
import { STORAGE_QUOTA_BYTES } from "@/lib/supabase/types";
import { formatBytes } from "@/lib/upload/queue";

export default function SettingsPage() {
  const { origins, scenes, reload, configured } = useConfig();
  const [usedBytes, setUsedBytes] = useState<number | null>(null);
  const [newOrigin, setNewOrigin] = useState("");
  const [newScene, setNewScene] = useState("");
  const [newSceneKind, setNewSceneKind] = useState<"work" | "subject">("work");

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    supabase
      .from("photos")
      .select("file_size")
      .then(({ data }) => {
        if (data) setUsedBytes(data.reduce((s, r) => s + (r.file_size as number), 0));
      });
  }, [configured]);

  if (!configured) {
    return (
      <main className="mx-auto max-w-2xl p-10 text-center text-gray-500">
        <h1 className="mb-2 text-xl font-bold text-gray-800">設定</h1>
        <p>クラウド(Supabase)を設定すると、産地・シーンの管理ができます。</p>
      </main>
    );
  }

  const supabase = createClient();

  const addOrigin = async () => {
    if (!newOrigin.trim()) return;
    await supabase.from("origins").insert({ name: newOrigin.trim(), sort_order: origins.length });
    setNewOrigin("");
    reload();
  };
  const deleteOrigin = async (id: string) => {
    if (!window.confirm("この産地を削除しますか?(写真は産地未設定になります)")) return;
    await supabase.from("origins").delete().eq("id", id);
    reload();
  };
  const addScene = async () => {
    if (!newScene.trim()) return;
    await supabase
      .from("scenes")
      .insert({ name: newScene.trim(), kind: newSceneKind, keywords: [], sort_order: scenes.length });
    setNewScene("");
    reload();
  };
  const deleteScene = async (id: string) => {
    if (!window.confirm("このシーンを削除しますか?(写真は未分類になります)")) return;
    await supabase.from("scenes").delete().eq("id", id);
    reload();
  };
  const updateKeywords = async (id: string, raw: string) => {
    const keywords = raw
      .split(/[,、\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    await supabase.from("scenes").update({ keywords }).eq("id", id);
    reload();
  };

  const usedPct = usedBytes != null ? Math.min(100, (usedBytes / STORAGE_QUOTA_BYTES) * 100) : 0;

  return (
    <main className="mx-auto max-w-3xl space-y-8 p-6">
      <h1 className="text-2xl font-bold">設定</h1>

      {/* 容量メーター */}
      <section className="rounded-xl border p-5">
        <h2 className="mb-2 font-semibold">ストレージ使用量</h2>
        <div className="h-3 w-full overflow-hidden rounded bg-gray-100">
          <div
            className={`h-full ${usedPct > 90 ? "bg-red-500" : "bg-amber-500"}`}
            style={{ width: `${usedPct}%` }}
          />
        </div>
        <p className="mt-2 text-sm text-gray-500">
          {usedBytes != null ? formatBytes(usedBytes) : "—"} / {formatBytes(STORAGE_QUOTA_BYTES)}{" "}
          ({usedPct.toFixed(1)}%)
        </p>
        {usedPct > 90 && (
          <p className="mt-1 text-xs text-red-600">
            無料枠の上限が近づいています。古い写真をZIP保存して削除するか、有料プランをご検討ください。
          </p>
        )}
      </section>

      {/* 産地 */}
      <section className="rounded-xl border p-5">
        <h2 className="mb-3 font-semibold">産地</h2>
        <ul className="mb-3 space-y-1.5">
          {origins.map((o) => (
            <li key={o.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <span>{o.name}</span>
              <button onClick={() => deleteOrigin(o.id)} className="text-xs text-red-500 hover:underline">
                削除
              </button>
            </li>
          ))}
          {origins.length === 0 && <li className="text-sm text-gray-400">産地が未登録です</li>}
        </ul>
        <div className="flex gap-2">
          <input
            value={newOrigin}
            onChange={(e) => setNewOrigin(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addOrigin()}
            placeholder="例: エチオピア イルガチェフェ"
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <button onClick={addOrigin} className="rounded-lg bg-amber-600 px-4 py-2 text-sm text-white hover:bg-amber-700">
            追加
          </button>
        </div>
      </section>

      {/* シーン */}
      <section className="rounded-xl border p-5">
        <h2 className="mb-1 font-semibold">シーン</h2>
        <p className="mb-3 text-xs text-gray-400">
          キーワードはフォルダ名・ファイル名からの自動提案に使われます(カンマ・スペース区切り)
        </p>
        <ul className="mb-3 space-y-1.5">
          {scenes.map((s) => (
            <li key={s.id} className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">
                  {s.name}
                  <span className="ml-2 text-xs text-gray-400">
                    {s.kind === "work" ? "作業工程" : "被写体"}
                  </span>
                </span>
                <button onClick={() => deleteScene(s.id)} className="text-xs text-red-500 hover:underline">
                  削除
                </button>
              </div>
              <input
                defaultValue={s.keywords.join(", ")}
                onBlur={(e) => updateKeywords(s.id, e.target.value)}
                placeholder="キーワード(例: 収穫, harvest, picking)"
                className="mt-1.5 w-full rounded border border-gray-200 bg-white px-2 py-1 text-xs"
              />
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <select
            value={newSceneKind}
            onChange={(e) => setNewSceneKind(e.target.value as "work" | "subject")}
            className="rounded-lg border border-gray-300 px-2 py-2 text-sm"
          >
            <option value="work">作業工程</option>
            <option value="subject">被写体</option>
          </select>
          <input
            value={newScene}
            onChange={(e) => setNewScene(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addScene()}
            placeholder="新しいシーン名"
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <button onClick={addScene} className="rounded-lg bg-amber-600 px-4 py-2 text-sm text-white hover:bg-amber-700">
            追加
          </button>
        </div>
      </section>
    </main>
  );
}
