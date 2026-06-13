import exifr from "exifr";

export interface PhotoMeta {
  takenAt: Date | null;
  /** EXIFが無くファイル更新日時で代用した場合 true */
  takenAtFromFile: boolean;
  make: string | null;
  model: string | null;
  lens: string | null;
}

/**
 * 変換前の元ファイルから EXIF を抽出する。
 * Canvas 変換でメタデータは消えるため、変換結果ではなく必ず元ファイルから取ること。
 * 優先順位は photo-sorter (get_metadata) を踏襲:
 * DateTimeOriginal → CreateDate → ファイル更新日時
 */
export async function extractMeta(file: File): Promise<PhotoMeta> {
  let data: Record<string, unknown> | null = null;
  try {
    data = await exifr.parse(file, {
      pick: ["Make", "Model", "LensModel", "DateTimeOriginal", "CreateDate"],
    });
  } catch {
    // EXIFが壊れている/非対応形式 → フォールバックに任せる
  }

  const exifDate = toDate(data?.DateTimeOriginal) ?? toDate(data?.CreateDate);
  return {
    takenAt: exifDate ?? (file.lastModified ? new Date(file.lastModified) : null),
    takenAtFromFile: !exifDate,
    make: toStr(data?.Make),
    model: toStr(data?.Model),
    lens: toStr(data?.LensModel),
  };
}

function toDate(v: unknown): Date | null {
  return v instanceof Date && !isNaN(v.getTime()) ? v : null;
}

function toStr(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  return s || null;
}
