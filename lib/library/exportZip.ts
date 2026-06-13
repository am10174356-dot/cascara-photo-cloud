import { SupabaseClient } from "@supabase/supabase-js";
import { Photo, PHOTOS_BUCKET } from "@/lib/supabase/types";
import { EXTENSIONS } from "@/lib/convert/types";
import { sanitize } from "@/lib/sorter/sanitize";
import { exportFolder, NameMaps } from "@/lib/library/tree";

/** ZIP1個あたりの上限(これを超えると複数ファイルに分割) */
const MAX_ZIP_BYTES = 300 * 1024 * 1024;
const CONCURRENCY = 4;

export interface ExportProgress {
  done: number;
  total: number;
}

/**
 * 選択写真を仕分け階層を保ったZIPでダウンロードする。
 * 合計300MB超は複数ZIPに自動分割。
 */
export async function exportPhotosAsZip(
  supabase: SupabaseClient,
  photos: Photo[],
  maps: NameMaps,
  onProgress?: (p: ExportProgress) => void,
): Promise<void> {
  if (photos.length === 0) return;
  const { default: JSZip } = await import("jszip");
  const { saveAs } = await import("file-saver");

  // 署名付きURLを発行
  const paths = photos.map((p) => p.storage_path);
  const { data: signed } = await supabase.storage
    .from(PHOTOS_BUCKET)
    .createSignedUrls(paths, 3600);
  const urlByPath = new Map<string, string>();
  signed?.forEach((s) => {
    if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
  });

  let zip = new JSZip();
  let zipBytes = 0;
  let part = 1;
  let done = 0;
  const usedNames = new Set<string>();
  const stamp = new Date().toISOString().slice(0, 10);
  const multipart = photos.reduce((s, p) => s + p.file_size, 0) > MAX_ZIP_BYTES;

  const flush = async () => {
    const blob = await zip.generateAsync({ type: "blob" });
    const suffix = multipart ? `_part${part}` : "";
    saveAs(blob, `cascara_export_${stamp}${suffix}.zip`);
    zip = new JSZip();
    zipBytes = 0;
    part++;
    usedNames.clear();
  };

  // 同時 CONCURRENCY 件で取得し、順次 zip へ
  for (let i = 0; i < photos.length; i += CONCURRENCY) {
    const batch = photos.slice(i, i + CONCURRENCY);
    const blobs = await Promise.all(
      batch.map(async (photo) => {
        const url = urlByPath.get(photo.storage_path);
        if (!url) return null;
        const res = await fetch(url);
        return res.ok ? await res.blob() : null;
      }),
    );
    for (let j = 0; j < batch.length; j++) {
      const photo = batch[j];
      const blob = blobs[j];
      done++;
      onProgress?.({ done, total: photos.length });
      if (!blob) continue;

      if (multipart && zipBytes + blob.size > MAX_ZIP_BYTES && zipBytes > 0) {
        await flush();
      }
      const folder = exportFolder(photo, maps)
        .split("/")
        .map(sanitize)
        .join("/");
      // 同フォルダ内の同名衝突に連番付与
      const ext = EXTENSIONS[photo.output_format];
      const base = sanitize(photo.original_filename.replace(/\.[^.]+$/, ""));
      let name = `${folder}/${base}${ext}`;
      let n = 1;
      while (usedNames.has(name)) name = `${folder}/${base}_${n++}${ext}`;
      usedNames.add(name);
      zip.file(name, blob);
      zipBytes += blob.size;
    }
  }
  await flush();
}
