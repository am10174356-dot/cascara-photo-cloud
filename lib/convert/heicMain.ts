/**
 * メインスレッド専用の HEIC デコード。
 * heic-to は内部で document.createElement("canvas") を使うため Worker では動かない。
 * Worker 側で createImageBitmap に失敗したファイルだけがここに来る
 * (Safari/macOS は HEIC をネイティブデコードできるので通常ここは通らない)。
 */
export async function decodeHeicToJpeg(file: Blob): Promise<Blob> {
  const { heicTo } = await import("heic-to");
  return heicTo({ blob: file, type: "image/jpeg", quality: 0.95 });
}

export async function isHeicFile(file: File): Promise<boolean> {
  try {
    const { isHeic } = await import("heic-to");
    return await isHeic(file);
  } catch {
    return /\.(heic|heif)$/i.test(file.name);
  }
}
