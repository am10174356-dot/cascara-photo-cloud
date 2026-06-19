// PDF を 1ページずつ描画して PNG Blob を生成する。
// 生成した Blob は既存の変換パイプライン(ConvertPool / fitToSize)へそのまま渡せる。
// pdfjs-dist は重い(約1MB)ため、PDF を扱うときだけ動的 import する。

export interface PdfPage {
  blob: Blob; // 描画結果(PNG)
  pageNumber: number;
  totalPages: number;
}

let workerReady = false;

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!workerReady) {
    // pdfjs v6 の worker は ES モジュール。workerSrc 経由だと pdfjs がクラシック
    // worker として生成し import.meta で失敗するため、module worker を自前で生成して
    // workerPort に渡す。worker は public/ の静的アセット(basePath 込み)を使う。
    // scripts/copy-pdf-worker.mjs が dev/build 前に public/ へコピーする。
    const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(`${base}/pdf.worker.min.mjs`, {
      type: "module",
    });
    workerReady = true;
  }
  return pdfjs;
}

/**
 * PDF の各ページを描画して PNG Blob の配列を返す。
 * @param maxEdge 1ページの長辺ピクセル数の目安(描画解像度)
 * @param onProgress ページごとの進捗コールバック
 */
export async function renderPdfPages(
  file: Blob,
  maxEdge = 2400,
  onProgress?: (page: number, total: number) => void,
): Promise<PdfPage[]> {
  const pdfjs = await loadPdfjs();
  const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const data = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data,
    // テキスト描画に必要な標準フォント / CMap データ(public/ に配置済み)。
    // 無いとテキストを含むPDFの描画が完了しない。
    cMapUrl: `${base}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${base}/standard_fonts/`,
  });
  const doc = await loadingTask.promise;
  const total = doc.numPages;
  const pages: PdfPage[] = [];

  try {
    for (let n = 1; n <= total; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const longest = Math.max(base.width, base.height);
      const scale = Math.min(4, Math.max(1, maxEdge / longest));
      const viewport = page.getViewport({ scale });

      // pdf.js v6 の描画は DOM の canvas を前提とするため OffscreenCanvas ではなく
      // HTMLCanvasElement を使う(本関数はメインスレッドで呼ばれる)。
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);

      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
      page.cleanup();

      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("PNG生成に失敗しました"))),
          "image/png",
        ),
      );
      pages.push({ blob, pageNumber: n, totalPages: total });
      onProgress?.(n, total);
    }
  } finally {
    await loadingTask.destroy();
  }
  return pages;
}

/** ページ画像のファイル名: 元PDF名 + _p1 など(複数ページ時のみ連番) */
export function pdfPageFilename(pdfName: string, page: number, total: number): string {
  const base = pdfName.replace(/\.pdf$/i, "");
  return total > 1 ? `${base}_p${page}.png` : `${base}.png`;
}
