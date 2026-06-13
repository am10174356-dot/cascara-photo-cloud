import { centerCrop, fitLongEdge, scaledSize } from "./geometry";
import { ConvertOptions, ConvertOutput, MIME_TYPES } from "./types";

const QUALITY_MIN = 0.3;
const QUALITY_MAX = 0.95;
const QUALITY_DEFAULT = 0.9;
const QUALITY_ITERATIONS = 7;
const SHRINK_RETRIES = 3;
const SCALE_MIN = 0.1;
const SCALE_ITERATIONS = 7;

type EncodeAt = (quality: number) => Promise<Blob>;

/**
 * 品質の二分探索。maxBytes 以下で最大品質の blob を返す。
 * 品質 QUALITY_MIN でも超過する場合は null。
 */
export async function searchQuality(
  encodeAt: EncodeAt,
  maxBytes: number,
): Promise<{ blob: Blob; quality: number } | null> {
  const atMin = await encodeAt(QUALITY_MIN);
  if (atMin.size > maxBytes) return null;

  let best = { blob: atMin, quality: QUALITY_MIN };
  let lo = QUALITY_MIN;
  let hi = QUALITY_MAX;
  for (let i = 0; i < QUALITY_ITERATIONS; i++) {
    const mid = (lo + hi) / 2;
    const blob = await encodeAt(mid);
    if (blob.size <= maxBytes) {
      best = { blob, quality: mid };
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return best;
}

function drawCanvas(
  bitmap: ImageBitmap,
  opts: ConvertOptions,
  scale: number,
): OffscreenCanvas {
  const crop = opts.aspectRatio
    ? centerCrop(bitmap.width, bitmap.height, opts.aspectRatio)
    : { sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height };
  const { width, height } = scaledSize(crop.sw, crop.sh, scale);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  if (opts.format === "jpeg") {
    // 透過PNG→JPEGで黒背景になるのを防ぐ
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(bitmap, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);
  return canvas;
}

async function encodeCanvas(
  canvas: OffscreenCanvas,
  opts: ConvertOptions,
  quality?: number,
): Promise<Blob> {
  return canvas.convertToBlob({
    type: MIME_TYPES[opts.format],
    quality,
  });
}

/**
 * リサイズ/クロップを適用し、maxBytes 以下に収めて変換する。
 * JPEG/WebP: 品質二分探索 → だめなら寸法縮小して再探索
 * PNG: ロスレスのため寸法スケールの二分探索のみ
 */
export async function fitToSize(
  bitmap: ImageBitmap,
  opts: ConvertOptions,
): Promise<ConvertOutput> {
  const baseScale = fitLongEdge(
    opts.aspectRatio
      ? centerCrop(bitmap.width, bitmap.height, opts.aspectRatio).sw
      : bitmap.width,
    opts.aspectRatio
      ? centerCrop(bitmap.width, bitmap.height, opts.aspectRatio).sh
      : bitmap.height,
    opts.maxLongEdge,
  );

  // 上限サイズなし: 一度だけエンコード
  if (!opts.maxBytes) {
    const canvas = drawCanvas(bitmap, opts, baseScale);
    const quality = opts.format === "png" ? undefined : QUALITY_DEFAULT;
    const blob = await encodeCanvas(canvas, opts, quality);
    return { blob, width: canvas.width, height: canvas.height, quality, scale: baseScale };
  }

  if (opts.format === "png") {
    return fitPngByScale(bitmap, opts, baseScale);
  }

  // JPEG / WebP: 品質二分探索 + 必要なら縮小リトライ
  let scale = baseScale;
  for (let attempt = 0; attempt <= SHRINK_RETRIES; attempt++) {
    const canvas = drawCanvas(bitmap, opts, scale);
    const found = await searchQuality(
      (q) => encodeCanvas(canvas, opts, q),
      opts.maxBytes,
    );
    if (found) {
      return {
        blob: found.blob,
        width: canvas.width,
        height: canvas.height,
        quality: found.quality,
        scale,
      };
    }
    // 品質最低でも超過 → 面積比から縮小率を見積もって再試行
    const atMin = await encodeCanvas(canvas, opts, QUALITY_MIN);
    scale *= Math.max(0.3, Math.min(0.95, Math.sqrt(opts.maxBytes / atMin.size)));
  }
  throw new Error("上限サイズまで圧縮できませんでした");
}

async function fitPngByScale(
  bitmap: ImageBitmap,
  opts: ConvertOptions,
  baseScale: number,
): Promise<ConvertOutput> {
  const maxBytes = opts.maxBytes!;
  const encodeAtScale = async (scale: number) => {
    const canvas = drawCanvas(bitmap, opts, scale);
    const blob = await encodeCanvas(canvas, opts);
    return { blob, width: canvas.width, height: canvas.height, scale };
  };

  const full = await encodeAtScale(baseScale);
  if (full.blob.size <= maxBytes) return full;

  let best: ConvertOutput | null = null;
  let lo = SCALE_MIN * baseScale;
  let hi = baseScale;
  for (let i = 0; i < SCALE_ITERATIONS; i++) {
    const mid = (lo + hi) / 2;
    const result = await encodeAtScale(mid);
    if (result.blob.size <= maxBytes) {
      best = result;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  if (!best) throw new Error("PNGを上限サイズまで縮小できませんでした");
  return best;
}

/** ライブラリ一覧用サムネイル(長辺 thumbEdge の WebP) */
export async function makeThumbnail(
  bitmap: ImageBitmap,
  thumbEdge = 320,
): Promise<Blob> {
  const scale = fitLongEdge(bitmap.width, bitmap.height, thumbEdge);
  const { width, height } = scaledSize(bitmap.width, bitmap.height, scale);
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  return canvas.convertToBlob({ type: "image/webp", quality: 0.7 });
}
