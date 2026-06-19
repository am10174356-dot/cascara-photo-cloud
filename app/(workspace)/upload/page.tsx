"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ConvertPool } from "@/lib/convert/pool";
import { ConvertOptions, FORMAT_LABELS, OutputFormat } from "@/lib/convert/types";
import { extractMeta, PhotoMeta } from "@/lib/exif/extract";
import { decodeRawPreview, isRaw } from "@/lib/convert/raw";
import { cameraLabel } from "@/lib/sorter/cameraLabel";
import { suggestScene } from "@/lib/sorter/suggestScene";
import {
  QueueItem,
  formatBytes,
  isAcceptedFile,
  isPdf,
  outputFilename,
} from "@/lib/upload/queue";
import { renderPdfPages, pdfPageFilename } from "@/lib/convert/pdf";
import { createClient } from "@/lib/supabase/client";
import { useConfig, sceneKeywords } from "@/lib/library/useConfig";
import { isDuplicate, savePhoto, sha256 } from "@/lib/upload/save";

const SIZE_PRESETS = [
  { label: "制限なし", mb: null },
  { label: "1MB以下", mb: 1 },
  { label: "2MB以下", mb: 2 },
  { label: "5MB以下", mb: 5 },
] as const;

const ASPECT_PRESETS = [
  { label: "そのまま", ratio: null },
  { label: "1:1", ratio: 1 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "3:2", ratio: 3 / 2 },
  { label: "16:9", ratio: 16 / 9 },
] as const;

let nextItemId = 1;

interface ItemExtra {
  scene: string | null; // 確定シーン名(提案 or 手動)
  cloudStatus?: "saved" | "duplicate" | "save-error";
  cloudError?: string;
}

export default function UploadPage() {
  const { origins, scenes, configured, reload } = useConfig();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [extra, setExtra] = useState<Record<number, ItemExtra>>({});
  const [format, setFormat] = useState<OutputFormat>("jpeg");
  const [sizePreset, setSizePreset] = useState<number>(1);
  const [customMb, setCustomMb] = useState<string>("");
  const [useCustomSize, setUseCustomSize] = useState(false);
  const [longEdge, setLongEdge] = useState<string>("");
  const [aspectIdx, setAspectIdx] = useState(0);
  const [originId, setOriginId] = useState<string>("");
  const [running, setRunning] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [loadStatus, setLoadStatus] = useState<string | null>(null);
  const poolRef = useRef<ConvertPool | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => poolRef.current?.destroy(), []);
  useEffect(() => {
    if (origins.length && !originId) setOriginId(origins[0].id);
  }, [origins, originId]);

  const setItemExtra = (id: number, patch: Partial<ItemExtra>) =>
    setExtra((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  // ファイル群をキューに登録し、EXIF をバックグラウンドで抽出して反映する。
  // entry.meta を渡した場合はそれを使い、抽出はスキップする(RAW: 元ファイルから抽出済み)。
  const registerItems = useCallback(
    (
      entries: { file: File; relPath: string; meta?: PhotoMeta | null }[],
      kw?: Record<string, string[]>,
    ) => {
      const created = entries.map((e) => {
        const suggested = suggestScene(e.relPath, kw);
        const item: QueueItem = {
          id: nextItemId++,
          file: e.file,
          relPath: e.relPath,
          meta: e.meta ?? null,
          suggestedScene: suggested,
          status: "waiting",
        };
        setExtra((prev) => ({ ...prev, [item.id]: { scene: suggested } }));
        return { item, needsMeta: e.meta === undefined };
      });
      setItems((prev) => [...prev, ...created.map((c) => c.item)]);
      (async () => {
        for (const { item, needsMeta } of created) {
          if (!needsMeta) continue;
          const meta = await extractMeta(item.file).catch(() => null);
          setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, meta } : it)));
        }
      })();
    },
    [],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      const kw = scenes.length ? sceneKeywords(scenes) : undefined;
      const relOf = (f: File) =>
        (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;

      // 通常画像はそのまま登録
      const images = files.filter(
        (f) => isAcceptedFile(f.name) && !isPdf(f.name) && !isRaw(f.name),
      );
      registerItems(
        images.map((file) => ({ file, relPath: relOf(file) })),
        kw,
      );

      // RAW は埋め込みJPEGプレビューを取り出して登録(EXIF は元RAWから抽出)
      const raws = files.filter((f) => isRaw(f.name));
      for (const raw of raws) {
        try {
          setLoadStatus(`${raw.name} を読み込み中…`);
          const preview = await decodeRawPreview(await raw.arrayBuffer());
          if (!preview) {
            setLoadStatus(`${raw.name}: プレビューを取得できませんでした(非対応のRAW形式)`);
            await new Promise((r) => setTimeout(r, 4000));
            continue;
          }
          const meta = await extractMeta(raw).catch(() => null);
          const file = new File([preview], raw.name, {
            type: "image/jpeg",
            lastModified: raw.lastModified,
          });
          registerItems([{ file, relPath: relOf(raw), meta }], kw);
        } catch (err) {
          setLoadStatus(
            `${raw.name} の読み込みに失敗しました: ${err instanceof Error ? err.message : String(err)}`,
          );
          await new Promise((r) => setTimeout(r, 4000));
        }
      }

      // PDF は各ページを画像に描画してから登録
      const pdfs = files.filter((f) => isPdf(f.name));
      for (const pdf of pdfs) {
        try {
          setLoadStatus(`${pdf.name} を読み込み中…`);
          const pages = await renderPdfPages(pdf, 2400, (p, t) =>
            setLoadStatus(`${pdf.name} を読み込み中… ${p}/${t}ページ`),
          );
          const baseRel = relOf(pdf);
          const prefix = baseRel.includes("/")
            ? baseRel.slice(0, baseRel.lastIndexOf("/") + 1)
            : "";
          registerItems(
            pages.map((pg) => {
              const name = pdfPageFilename(pdf.name, pg.pageNumber, pg.totalPages);
              const file = new File([pg.blob], name, {
                type: "image/png",
                lastModified: pdf.lastModified,
              });
              return { file, relPath: prefix + name };
            }),
            kw,
          );
        } catch (err) {
          setLoadStatus(
            `${pdf.name} の読み込みに失敗しました: ${err instanceof Error ? err.message : String(err)}`,
          );
          await new Promise((r) => setTimeout(r, 4000));
        }
      }
      setLoadStatus(null);
    },
    [scenes, registerItems],
  );

  const onDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const entries = Array.from(e.dataTransfer.items)
        .map((i) => i.webkitGetAsEntry?.())
        .filter(Boolean) as FileSystemEntry[];
      if (entries.some((en) => en.isDirectory)) {
        const collected: File[] = [];
        await Promise.all(entries.map((en) => walkEntry(en, "", collected)));
        addFiles(collected);
      } else {
        addFiles(Array.from(e.dataTransfer.files));
      }
    },
    [addFiles],
  );

  const buildOptions = (): ConvertOptions => {
    let maxBytes: number | undefined;
    if (useCustomSize) {
      const mb = parseFloat(customMb);
      maxBytes = isFinite(mb) && mb > 0 ? Math.round(mb * 1024 * 1024) : undefined;
    } else {
      const mb = SIZE_PRESETS[sizePreset].mb;
      maxBytes = mb ? mb * 1024 * 1024 : undefined;
    }
    const edge = parseInt(longEdge, 10);
    return {
      format,
      maxBytes,
      maxLongEdge: isFinite(edge) && edge > 0 ? edge : undefined,
      aspectRatio: ASPECT_PRESETS[aspectIdx].ratio ?? undefined,
    };
  };

  const startConversion = async () => {
    if (running) return;
    setRunning(true);
    const options = buildOptions();
    poolRef.current ??= new ConvertPool();
    const pool = poolRef.current;
    const supabase = configured ? createClient() : null;
    const sceneIdByName = new Map(scenes.map((s) => [s.name, s.id]));
    const targets = items.filter((it) => it.status === "waiting" || it.status === "error");
    setItems((prev) =>
      prev.map((it) =>
        targets.some((t) => t.id === it.id)
          ? { ...it, status: "converting", error: undefined }
          : it,
      ),
    );

    await Promise.all(
      targets.map(async (item) => {
        try {
          // クラウド保存時は重複チェック+サムネ生成
          let hash: string | null = null;
          if (supabase) {
            hash = await sha256(item.file);
            if (await isDuplicate(supabase, hash)) {
              setItemExtra(item.id, { cloudStatus: "duplicate" });
              setItems((prev) =>
                prev.map((it) => (it.id === item.id ? { ...it, status: "done" } : it)),
              );
              return;
            }
          }
          const r = await pool.convert(item.file, options, !!supabase);
          setItems((prev) =>
            prev.map((it) => (it.id === item.id ? { ...it, status: "done", result: r } : it)),
          );

          if (supabase) {
            try {
              const sceneName = extra[item.id]?.scene ?? item.suggestedScene;
              await savePhoto(supabase, {
                blob: r.blob,
                thumb: r.thumb,
                format,
                width: r.width,
                height: r.height,
                originalFilename: item.file.name,
                originalFolder: item.relPath.includes("/")
                  ? item.relPath.slice(0, item.relPath.lastIndexOf("/"))
                  : null,
                meta: item.meta,
                contentHash: hash,
                originId: originId || null,
                sceneId: sceneName ? sceneIdByName.get(sceneName) ?? null : null,
              });
              setItemExtra(item.id, { cloudStatus: "saved" });
            } catch (saveErr) {
              setItemExtra(item.id, {
                cloudStatus: "save-error",
                cloudError: saveErr instanceof Error ? saveErr.message : String(saveErr),
              });
            }
          }
        } catch (err) {
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id
                ? { ...it, status: "error", error: err instanceof Error ? err.message : String(err) }
                : it,
            ),
          );
        }
      }),
    );
    setRunning(false);
  };

  const downloadOne = (item: QueueItem) => {
    if (!item.result) return;
    const url = URL.createObjectURL(item.result.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = outputFilename(item.file.name, format);
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadAllZip = async () => {
    const done = items.filter((it) => it.status === "done" && it.result);
    if (done.length === 0) return;
    const { default: JSZip } = await import("jszip");
    const { saveAs } = await import("file-saver");
    const zip = new JSZip();
    const used = new Set<string>();
    for (const item of done) {
      let name = outputFilename(item.file.name, format);
      let n = 1;
      while (used.has(name)) {
        name = outputFilename(item.file.name, format).replace(/(\.[^.]+)$/, `_${n++}$1`);
      }
      used.add(name);
      zip.file(name, item.result!.blob);
    }
    const blob = await zip.generateAsync({ type: "blob" });
    saveAs(blob, `変換済み_${new Date().toISOString().slice(0, 10)}.zip`);
  };

  const addOrigin = async () => {
    const name = window.prompt("追加する産地名を入力してください");
    if (!name || !configured) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("origins")
      .insert({ name, sort_order: origins.length })
      .select()
      .single();
    await reload();
    if (data) setOriginId(data.id);
  };

  const clearItems = () => {
    if (!running) {
      setItems([]);
      setExtra({});
    }
  };

  const doneCount = items.filter((i) => i.status === "done").length;
  const errorCount = items.filter((i) => i.status === "error").length;
  const savedCount = Object.values(extra).filter((e) => e.cloudStatus === "saved").length;
  const progress = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  return (
    <main className="mx-auto max-w-5xl p-6 space-y-6">
      <header>
        <h1 className="text-2xl font-bold">画像変換</h1>
        <p className="mt-1 text-sm text-gray-500">
          写真・PDF・RAW を選んで、サイズ・形式を変換します(JPEG / PNG / HEIC / WebP / PDF / RAW 対応)
          {configured ? "。変換後はクラウドに自動保存・仕分けされます。" : ""}
        </p>
        {!configured && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            クラウド未設定のためローカル変換のみ動作中(ダウンロードは可能)。
            Supabase を設定するとログイン・自動仕分け保存が有効になります。
          </p>
        )}
      </header>

      {/* ドロップゾーン */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
          dragOver ? "border-amber-500 bg-amber-50" : "border-gray-300"
        }`}
      >
        <p className="text-gray-600">ここに写真・PDF・RAW・フォルダをドラッグ&ドロップ</p>
        {loadStatus && <p className="mt-2 text-sm text-amber-700">{loadStatus}</p>}
        <div className="mt-4 flex justify-center gap-3">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg bg-amber-600 px-5 py-2.5 font-medium text-white hover:bg-amber-700"
          >
            ファイルを選択
          </button>
          <button
            onClick={() => folderInputRef.current?.click()}
            className="rounded-lg border border-amber-600 px-5 py-2.5 font-medium text-amber-700 hover:bg-amber-50"
          >
            フォルダを選択
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.pdf,.cr2,.cr3,.nef,.arw,.dng,.raf,.rw2,.orf,image/*,application/pdf"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(Array.from(e.target.files));
            e.target.value = "";
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          // @ts-expect-error 非標準属性(フォルダ選択)
          webkitdirectory=""
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(Array.from(e.target.files));
            e.target.value = "";
          }}
        />
      </div>

      {/* 変換設定 */}
      <section className="space-y-4 rounded-xl border p-5">
        <h2 className="font-semibold">変換設定</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium">出力形式</label>
            <div className="flex gap-2">
              {(Object.keys(FORMAT_LABELS) as OutputFormat[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFormat(f)}
                  className={`rounded-lg border px-4 py-2 text-sm ${
                    format === f
                      ? "border-amber-600 bg-amber-600 text-white"
                      : "border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  {FORMAT_LABELS[f]}
                </button>
              ))}
            </div>
            {format === "png" && (useCustomSize || SIZE_PRESETS[sizePreset].mb) && (
              <p className="mt-1.5 text-xs text-amber-700">
                PNGはロスレスのため、上限サイズに収める際は画像が縮小されます(WebP推奨)
              </p>
            )}
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">上限ファイルサイズ</label>
            <div className="flex flex-wrap gap-2">
              {SIZE_PRESETS.map((p, i) => (
                <button
                  key={p.label}
                  onClick={() => {
                    setSizePreset(i);
                    setUseCustomSize(false);
                  }}
                  className={`rounded-lg border px-3 py-2 text-sm ${
                    !useCustomSize && sizePreset === i
                      ? "border-amber-600 bg-amber-600 text-white"
                      : "border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <div
                className={`flex items-center gap-1 rounded-lg border px-2 ${
                  useCustomSize ? "border-amber-600 ring-1 ring-amber-600" : "border-gray-300"
                }`}
              >
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  placeholder="自由入力"
                  value={customMb}
                  onFocus={() => setUseCustomSize(true)}
                  onChange={(e) => {
                    setCustomMb(e.target.value);
                    setUseCustomSize(true);
                  }}
                  className="w-20 py-2 text-sm outline-none"
                />
                <span className="text-sm text-gray-500">MB</span>
              </div>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">長辺の最大ピクセル数(任意)</label>
            <input
              type="number"
              min="1"
              placeholder="例: 2000(空欄=変更しない)"
              value={longEdge}
              onChange={(e) => setLongEdge(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium">縦横比(中央切り抜き)</label>
            <div className="flex flex-wrap gap-2">
              {ASPECT_PRESETS.map((p, i) => (
                <button
                  key={p.label}
                  onClick={() => setAspectIdx(i)}
                  className={`rounded-lg border px-3 py-2 text-sm ${
                    aspectIdx === i
                      ? "border-amber-600 bg-amber-600 text-white"
                      : "border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 産地(クラウド設定時のみ) */}
        {configured && (
          <div>
            <label className="mb-1.5 block text-sm font-medium">産地(仕分け先)</label>
            <div className="flex items-center gap-2">
              <select
                value={originId}
                onChange={(e) => setOriginId(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                {origins.length === 0 && <option value="">(産地未登録)</option>}
                {origins.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <button
                onClick={addOrigin}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50"
              >
                ＋産地を追加
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 実行 + 進捗 */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={startConversion}
          disabled={running || items.length === 0}
          className="rounded-lg bg-amber-600 px-6 py-3 font-bold text-white hover:bg-amber-700 disabled:opacity-40"
        >
          {running ? "変換中..." : configured ? "変換してクラウド保存" : "変換開始"}
        </button>
        <button
          onClick={downloadAllZip}
          disabled={doneCount === 0}
          className="rounded-lg border border-gray-300 px-5 py-3 text-sm font-medium hover:bg-gray-50 disabled:opacity-40"
        >
          まとめてZIPダウンロード({doneCount})
        </button>
        <button
          onClick={clearItems}
          disabled={running || items.length === 0}
          className="rounded-lg px-4 py-3 text-sm text-gray-500 hover:text-gray-800 disabled:opacity-40"
        >
          クリア
        </button>
        {items.length > 0 && (
          <span className="ml-auto text-sm text-gray-500">
            {doneCount}/{items.length} 完了
            {configured && savedCount > 0 && (
              <span className="ml-1 text-emerald-600">(保存 {savedCount})</span>
            )}
            {errorCount > 0 && <span className="ml-1 text-red-600">(エラー {errorCount})</span>}
          </span>
        )}
      </div>
      {running && (
        <div className="h-2 w-full overflow-hidden rounded bg-gray-100">
          <div className="h-full bg-amber-500 transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}

      {/* 一覧 */}
      {items.length > 0 && (
        <section className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2 font-medium">ファイル名</th>
                <th className="px-3 py-2 font-medium">元サイズ</th>
                <th className="px-3 py-2 font-medium">撮影日</th>
                <th className="px-3 py-2 font-medium">カメラ</th>
                <th className="px-3 py-2 font-medium">シーン</th>
                <th className="px-3 py-2 font-medium">状態</th>
                <th className="px-3 py-2 font-medium">変換後</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="max-w-[14rem] truncate px-3 py-2" title={item.relPath}>
                    {item.file.name}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-500">
                    {formatBytes(item.file.size)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-500">
                    {item.meta?.takenAt
                      ? item.meta.takenAt.toLocaleDateString("ja-JP") +
                        (item.meta.takenAtFromFile ? " *" : "")
                      : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-500">
                    {cameraLabel(item.meta?.make, item.meta?.model) ?? "カメラ不明"}
                  </td>
                  <td className="px-3 py-2">
                    {configured ? (
                      <select
                        value={extra[item.id]?.scene ?? ""}
                        onChange={(e) =>
                          setItemExtra(item.id, { scene: e.target.value || null })
                        }
                        className="rounded border border-gray-300 px-2 py-1 text-xs"
                      >
                        <option value="">未分類</option>
                        {scenes.map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    ) : item.suggestedScene ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs text-emerald-800">
                        {item.suggestedScene}
                      </span>
                    ) : (
                      <span className="text-xs text-gray-400">未分類</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <StatusBadge
                      status={item.status}
                      error={item.error}
                      cloud={extra[item.id]?.cloudStatus}
                      cloudError={extra[item.id]?.cloudError}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-500">
                    {item.result
                      ? `${formatBytes(item.result.blob.size)} (${item.result.width}×${item.result.height})`
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {item.status === "done" && item.result && (
                      <button
                        onClick={() => downloadOne(item)}
                        className="rounded border border-gray-300 px-3 py-1 text-xs hover:bg-gray-50"
                      >
                        保存
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-3 py-2 text-xs text-gray-400">* 印は EXIF が無いためファイル日時を使用</p>
        </section>
      )}
    </main>
  );
}

function StatusBadge({
  status,
  error,
  cloud,
  cloudError,
}: {
  status: QueueItem["status"];
  error?: string;
  cloud?: ItemExtra["cloudStatus"];
  cloudError?: string;
}) {
  if (status === "error")
    return (
      <span className="text-red-600" title={error}>
        エラー
      </span>
    );
  if (status === "converting") return <span className="text-amber-600">変換中…</span>;
  if (status === "waiting") return <span className="text-gray-400">待機</span>;
  // done
  if (cloud === "saved") return <span className="text-emerald-600">保存済</span>;
  if (cloud === "duplicate") return <span className="text-gray-500">重複(スキップ)</span>;
  if (cloud === "save-error")
    return (
      <span className="text-red-600" title={cloudError}>
        保存失敗
      </span>
    );
  return <span className="text-emerald-600">完了</span>;
}

async function walkEntry(entry: FileSystemEntry, prefix: string, out: File[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((res, rej) =>
      (entry as FileSystemFileEntry).file(res, rej),
    );
    if (isAcceptedFile(file.name)) {
      Object.defineProperty(file, "webkitRelativePath", {
        value: prefix + file.name,
        configurable: true,
      });
      out.push(file);
    }
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    let batch: FileSystemEntry[];
    do {
      batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
      for (const child of batch) await walkEntry(child, prefix + entry.name + "/", out);
    } while (batch.length > 0);
  }
}
