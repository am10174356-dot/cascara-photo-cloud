"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { usePhotos } from "@/lib/library/usePhotos";
import { useConfig } from "@/lib/library/useConfig";
import { buildTree, filterByPath, NameMaps } from "@/lib/library/tree";
import { exportPhotosAsZip } from "@/lib/library/exportZip";
import { TreeView } from "@/components/TreeView";
import { formatBytes } from "@/lib/upload/queue";
import { PHOTOS_BUCKET, THUMBS_BUCKET, Photo } from "@/lib/supabase/types";

export default function LibraryPage() {
  const { photos, thumbUrls, loading, reload, configured } = usePhotos();
  const { origins, scenes } = useConfig();
  const [selectedPath, setSelectedPath] = useState<string[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [lastClicked, setLastClicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const maps: NameMaps = useMemo(
    () => ({
      origins: new Map(origins.map((o) => [o.id, o.name])),
      scenes: new Map(scenes.map((s) => [s.id, s.name])),
    }),
    [origins, scenes],
  );

  const tree = useMemo(() => buildTree(photos, maps), [photos, maps]);
  const visible = useMemo(
    () => filterByPath(photos, maps, selectedPath),
    [photos, maps, selectedPath],
  );
  const checkedPhotos = useMemo(
    () => photos.filter((p) => checked.has(p.id)),
    [photos, checked],
  );

  if (!configured) {
    return (
      <main className="mx-auto max-w-2xl p-10 text-center text-gray-500">
        <h1 className="mb-2 text-xl font-bold text-gray-800">ライブラリ</h1>
        <p>クラウド(Supabase)を設定すると、変換した写真がここに自動仕分け保存されます。</p>
      </main>
    );
  }

  const toggle = (id: string, shift: boolean) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (shift && lastClicked) {
        const ids = visible.map((p) => p.id);
        const a = ids.indexOf(lastClicked);
        const b = ids.indexOf(id);
        if (a >= 0 && b >= 0) {
          const [lo, hi] = a < b ? [a, b] : [b, a];
          for (let i = lo; i <= hi; i++) next.add(ids[i]);
        }
      } else if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    setLastClicked(id);
  };

  const selectAllVisible = () => {
    setChecked((prev) => {
      const next = new Set(prev);
      const allIn = visible.every((p) => next.has(p.id));
      visible.forEach((p) => (allIn ? next.delete(p.id) : next.add(p.id)));
      return next;
    });
  };

  const downloadSelected = async () => {
    if (checkedPhotos.length === 0) return;
    setBusy("エクスポート中…");
    try {
      const supabase = createClient();
      await exportPhotosAsZip(supabase, checkedPhotos, maps, (p) =>
        setBusy(`エクスポート中… ${p.done}/${p.total}`),
      );
    } finally {
      setBusy(null);
    }
  };

  const bulkSetOrigin = async (originId: string) => {
    if (checkedPhotos.length === 0) return;
    setBusy("産地を変更中…");
    const supabase = createClient();
    await supabase
      .from("photos")
      .update({ origin_id: originId || null })
      .in("id", Array.from(checked));
    await reload();
    setBusy(null);
  };

  const bulkSetScene = async (sceneId: string) => {
    if (checkedPhotos.length === 0) return;
    setBusy("シーンを変更中…");
    const supabase = createClient();
    await supabase
      .from("photos")
      .update({ scene_id: sceneId || null })
      .in("id", Array.from(checked));
    await reload();
    setBusy(null);
  };

  const deleteSelected = async () => {
    if (checkedPhotos.length === 0) return;
    if (!window.confirm(`${checkedPhotos.length}件を削除します。よろしいですか?`)) return;
    setBusy("削除中…");
    const supabase = createClient();
    await supabase.storage.from(PHOTOS_BUCKET).remove(checkedPhotos.map((p) => p.storage_path));
    await supabase.storage
      .from(THUMBS_BUCKET)
      .remove(checkedPhotos.map((p) => p.thumb_path).filter(Boolean) as string[]);
    await supabase.from("photos").delete().in("id", Array.from(checked));
    setChecked(new Set());
    await reload();
    setBusy(null);
  };

  return (
    <main className="mx-auto flex max-w-6xl gap-6 p-6">
      {/* ツリー */}
      <aside className="w-60 shrink-0">
        <h2 className="mb-2 font-semibold">フォルダ</h2>
        <p className="mb-2 text-xs text-gray-400">産地 ▶ シーン ▶ 撮影日 ▶ カメラ ▶ 形式</p>
        <TreeView nodes={tree} selectedPath={selectedPath} onSelect={setSelectedPath} total={photos.length} />
      </aside>

      {/* グリッド */}
      <section className="flex-1">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold">ライブラリ</h1>
          <span className="text-sm text-gray-400">{visible.length}件</span>
          <button
            onClick={selectAllVisible}
            className="ml-auto rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50"
          >
            表示中を全選択
          </button>
        </div>

        {/* 一括操作バー */}
        {checked.size > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm">
            <span className="font-medium text-amber-800">{checked.size}件選択中</span>
            <button
              onClick={downloadSelected}
              disabled={!!busy}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-white hover:bg-amber-700 disabled:opacity-50"
            >
              ZIPダウンロード
            </button>
            <select
              defaultValue=""
              onChange={(e) => {
                bulkSetOrigin(e.target.value);
                e.target.value = "";
              }}
              className="rounded-lg border border-gray-300 px-2 py-1.5"
            >
              <option value="" disabled>
                産地を一括変更
              </option>
              {origins.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <select
              defaultValue=""
              onChange={(e) => {
                bulkSetScene(e.target.value);
                e.target.value = "";
              }}
              className="rounded-lg border border-gray-300 px-2 py-1.5"
            >
              <option value="" disabled>
                シーンを一括変更
              </option>
              <option value="">未分類にする</option>
              {scenes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              onClick={deleteSelected}
              disabled={!!busy}
              className="rounded-lg border border-red-300 px-3 py-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              削除
            </button>
            <button
              onClick={() => setChecked(new Set())}
              className="rounded-lg px-2 py-1.5 text-gray-500 hover:text-gray-800"
            >
              選択解除
            </button>
            {busy && <span className="text-amber-700">{busy}</span>}
          </div>
        )}

        {loading ? (
          <p className="py-20 text-center text-gray-400">読み込み中…</p>
        ) : visible.length === 0 ? (
          <p className="py-20 text-center text-gray-400">写真がありません</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {visible.map((photo) => (
              <PhotoCard
                key={photo.id}
                photo={photo}
                thumbUrl={photo.thumb_path ? thumbUrls[photo.thumb_path] : undefined}
                checked={checked.has(photo.id)}
                onToggle={(shift) => toggle(photo.id, shift)}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function PhotoCard({
  photo,
  thumbUrl,
  checked,
  onToggle,
}: {
  photo: Photo;
  thumbUrl?: string;
  checked: boolean;
  onToggle: (shift: boolean) => void;
}) {
  return (
    <button
      onClick={(e) => onToggle(e.shiftKey)}
      className={`group relative aspect-square overflow-hidden rounded-lg border-2 bg-gray-100 ${
        checked ? "border-amber-500 ring-2 ring-amber-300" : "border-transparent"
      }`}
      title={photo.original_filename}
    >
      {thumbUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumbUrl} alt={photo.original_filename} className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full items-center justify-center text-xs text-gray-400">
          {photo.output_format.toUpperCase()}
        </span>
      )}
      <span
        className={`absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded border bg-white text-xs ${
          checked ? "border-amber-500 text-amber-600" : "border-gray-300 text-transparent group-hover:border-gray-400"
        }`}
      >
        ✓
      </span>
      <span className="absolute bottom-0 left-0 right-0 truncate bg-black/50 px-1.5 py-0.5 text-left text-[10px] text-white">
        {formatBytes(photo.file_size)}
      </span>
    </button>
  );
}
