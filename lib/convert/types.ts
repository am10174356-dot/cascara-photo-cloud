export type OutputFormat = "jpeg" | "png" | "webp";

export const MIME_TYPES: Record<OutputFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export const EXTENSIONS: Record<OutputFormat, string> = {
  jpeg: ".jpg",
  png: ".png",
  webp: ".webp",
};

export const FORMAT_LABELS: Record<OutputFormat, string> = {
  jpeg: "JPEG",
  png: "PNG",
  webp: "WebP",
};

export interface ConvertOptions {
  format: OutputFormat;
  /** 上限ファイルサイズ(バイト)。未指定なら品質0.9固定 */
  maxBytes?: number;
  /** 長辺の最大ピクセル数 */
  maxLongEdge?: number;
  /** 幅/高さ。指定すると中央クロップ */
  aspectRatio?: number;
}

export interface ConvertOutput {
  blob: Blob;
  width: number;
  height: number;
  /** jpeg/webp のみ。最終採用品質 */
  quality?: number;
  /** サイズ収束のために適用された縮小率(1なら原寸) */
  scale: number;
}
