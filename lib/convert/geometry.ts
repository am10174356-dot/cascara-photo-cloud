export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/** 指定アスペクト比(幅/高さ)で中央クロップする矩形を返す */
export function centerCrop(width: number, height: number, aspect: number): CropRect {
  const current = width / height;
  if (Math.abs(current - aspect) < 1e-6) {
    return { sx: 0, sy: 0, sw: width, sh: height };
  }
  if (current > aspect) {
    const sw = Math.round(height * aspect);
    return { sx: Math.floor((width - sw) / 2), sy: 0, sw, sh: height };
  }
  const sh = Math.round(width / aspect);
  return { sx: 0, sy: Math.floor((height - sh) / 2), sw: width, sh };
}

/** 長辺を maxLongEdge に収める縮小率(拡大はしない) */
export function fitLongEdge(width: number, height: number, maxLongEdge?: number): number {
  if (!maxLongEdge || maxLongEdge <= 0) return 1;
  const longEdge = Math.max(width, height);
  return longEdge <= maxLongEdge ? 1 : maxLongEdge / longEdge;
}

export function scaledSize(w: number, h: number, scale: number): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}
