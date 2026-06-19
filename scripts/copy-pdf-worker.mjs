// pdfjs-dist の worker / 標準フォント / CMap を public/ にコピーする(dev/build 前に自動実行)。
// 静的ホスティングでは worker・フォントデータを固定URLの静的アセットとして配信するのが最も確実。
// (フォントデータが無いとテキストを含むPDFの描画が無限待ちになる)
import { copyFile, mkdir, cp } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = join(root, "node_modules/pdfjs-dist");
const pub = join(root, "public");

await mkdir(pub, { recursive: true });
await copyFile(
  join(pkg, "build/pdf.worker.min.mjs"),
  join(pub, "pdf.worker.min.mjs"),
);
await cp(join(pkg, "standard_fonts"), join(pub, "standard_fonts"), { recursive: true });
await cp(join(pkg, "cmaps"), join(pub, "cmaps"), { recursive: true });
console.log("copied pdf worker + standard_fonts + cmaps -> public/");
