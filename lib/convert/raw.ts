// RAW ファイルから埋め込みJPEGプレビューを取り出す。
// ブラウザは RAW を直接デコードできないが、多くのカメラ(Canon CR2/CR3, Sony ARW,
// Nikon NEF, Adobe DNG, Fuji RAF 等)は RAW 内に高解像度のJPEGプレビューを埋め込む。
// その最大のJPEGセグメント(SOI 0xFFD8 〜 EOI 0xFFD9)を抽出して画像として扱う。

const RAW_EXTS = [
  "cr2", "cr3", "nef", "nrw", "arw", "sr2", "srf", "dng",
  "raf", "rw2", "orf", "pef", "srw", "raw", "3fr", "fff", "iiq",
];

export function isRaw(name: string): boolean {
  const m = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return !!m && RAW_EXTS.includes(m[1]);
}

export interface JpegSegment {
  start: number;
  end: number;
}

/**
 * SOI(start)から JPEG マーカーを解析して真の EOI 位置を返す。
 * APP1(EXIF)等に埋め込まれたサムネイルJPEG(入れ子の SOI/EOI)を正しくスキップする。
 * 解析できなければ -1。
 */
function findJpegEnd(bytes: Uint8Array, start: number): number {
  const len = bytes.length;
  let p = start + 2; // SOI の次から
  while (p < len - 1) {
    if (bytes[p] !== 0xff) {
      p++;
      continue;
    }
    let marker = bytes[p + 1];
    // 0xFF のフィルをスキップ
    while (marker === 0xff && p + 2 < len) {
      p++;
      marker = bytes[p + 1];
    }
    if (marker === 0xd9) return p + 2; // EOI
    // 長さを持たないマーカー(RSTn / TEM / 予約)
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0x00) {
      p += 2;
      continue;
    }
    if (p + 4 > len) return -1;
    const segLen = (bytes[p + 2] << 8) | bytes[p + 3];
    if (segLen < 2) return -1;
    if (marker === 0xda) {
      // SOS: ヘッダの後はエントロピー符号化データ。次の非RSTマーカーまで走査
      p += 2 + segLen;
      while (p < len - 1) {
        if (
          bytes[p] === 0xff &&
          bytes[p + 1] !== 0x00 &&
          !(bytes[p + 1] >= 0xd0 && bytes[p + 1] <= 0xd7)
        )
          break;
        p++;
      }
      continue;
    }
    p += 2 + segLen; // APPn / DQT / DHT 等は長さ分スキップ(入れ子サムネも丸ごと飛ばす)
  }
  return -1;
}

/** バッファ内の全トップレベルJPEG(SOI〜真のEOI)を列挙する */
export function findJpegSegments(bytes: Uint8Array): JpegSegment[] {
  const segments: JpegSegment[] = [];
  const len = bytes.length - 1;
  let i = 0;
  while (i < len) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8) {
      const end = findJpegEnd(bytes, i);
      if (end > 0) {
        segments.push({ start: i, end });
        i = end; // この JPEG の後ろから次を探す(入れ子は飛ばす)
        continue;
      }
    }
    i++;
  }
  return segments;
}

/**
 * RAW から最大の埋め込みJPEG(=フルサイズに近いプレビュー)を Blob で返す。
 * 見つからなければ null(その形式は非対応)。
 * サイズ降順の候補も返すので、デコード失敗時に次を試せる。
 */
export function extractRawPreviews(buffer: ArrayBuffer): Blob[] {
  const bytes = new Uint8Array(buffer);
  const segments = findJpegSegments(bytes);
  return segments
    .sort((a, b) => b.end - b.start - (a.end - a.start))
    .map((s) => new Blob([bytes.slice(s.start, s.end)], { type: "image/jpeg" }));
}

/**
 * RAW のプレビューのうち、実際にデコードできる最大のものを返す。
 * すべて失敗すれば null。
 */
export async function decodeRawPreview(buffer: ArrayBuffer): Promise<Blob | null> {
  const candidates = extractRawPreviews(buffer);
  for (const blob of candidates) {
    // 小さすぎる候補(サムネイル)も含むが、大きい順なので最初に通るものが最良
    try {
      const bitmap = await createImageBitmap(blob);
      const w = bitmap.width;
      bitmap.close();
      // 64px 未満の極小サムネイルは実用的でないので除外
      if (w >= 64) return blob;
    } catch {
      // 次の候補へ
    }
  }
  return null;
}
