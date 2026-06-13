import { fitToSize, makeThumbnail } from "./fitToSize";
import { ConvertOptions } from "./types";

export interface ConvertRequest {
  id: number;
  blob: Blob;
  options: ConvertOptions;
  /** Phase 2 以降: サムネイルも生成する */
  withThumbnail?: boolean;
}

export type ConvertResponse =
  | {
      id: number;
      kind: "result";
      blob: Blob;
      width: number;
      height: number;
      quality?: number;
      scale: number;
      thumb?: Blob;
    }
  | { id: number; kind: "needs-main-decode" }
  | { id: number; kind: "error"; message: string };

self.onmessage = async (e: MessageEvent<ConvertRequest>) => {
  const { id, blob, options, withThumbnail } = e.data;
  let bitmap: ImageBitmap | null = null;
  try {
    try {
      bitmap = await createImageBitmap(blob);
    } catch {
      // HEIC 等、このブラウザの Worker でデコードできない形式
      // → メインスレッド(heic-to)でのデコードを依頼
      post({ id, kind: "needs-main-decode" });
      return;
    }
    const result = await fitToSize(bitmap, options);
    const thumb = withThumbnail ? await makeThumbnail(bitmap) : undefined;
    post({
      id,
      kind: "result",
      blob: result.blob,
      width: result.width,
      height: result.height,
      quality: result.quality,
      scale: result.scale,
      thumb,
    });
  } catch (err) {
    post({ id, kind: "error", message: err instanceof Error ? err.message : String(err) });
  } finally {
    bitmap?.close();
  }
};

function post(msg: ConvertResponse) {
  (self as unknown as Worker).postMessage(msg);
}
