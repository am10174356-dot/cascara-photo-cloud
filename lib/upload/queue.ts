import { PhotoMeta } from "@/lib/exif/extract";
import { OutputFormat } from "@/lib/convert/types";

export type ItemStatus = "waiting" | "converting" | "done" | "error";

export interface QueueItem {
  id: number;
  file: File;
  /** フォルダ選択時の相対パス(シーン提案の入力) */
  relPath: string;
  meta: PhotoMeta | null;
  suggestedScene: string | null;
  status: ItemStatus;
  error?: string;
  result?: {
    blob: Blob;
    width: number;
    height: number;
    quality?: number;
    scale: number;
  };
}

const ACCEPTED = /\.(jpe?g|png|webp|heic|heif)$/i;

export function isAcceptedImage(name: string): boolean {
  return ACCEPTED.test(name);
}

/** 出力ファイル名(拡張子を変換後形式に差し替え) */
export function outputFilename(original: string, format: OutputFormat): string {
  const base = original.replace(/\.[^.]+$/, "");
  const ext = { jpeg: ".jpg", png: ".png", webp: ".webp" }[format];
  return base + ext;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
