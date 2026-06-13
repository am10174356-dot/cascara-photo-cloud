import { decodeHeicToJpeg } from "./heicMain";
import type { ConvertRequest, ConvertResponse } from "./convert.worker";
import { ConvertOptions } from "./types";

export interface PoolResult {
  blob: Blob;
  width: number;
  height: number;
  quality?: number;
  scale: number;
  thumb?: Blob;
}

interface Job {
  blob: Blob;
  options: ConvertOptions;
  withThumbnail: boolean;
  decodedOnMain: boolean;
  resolve: (r: PoolResult) => void;
  reject: (e: Error) => void;
}

function defaultPoolSize(): number {
  if (typeof navigator === "undefined") return 2;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (isIOS) return 1;
  return Math.min(3, Math.max(2, (navigator.hardwareConcurrency || 4) - 1));
}

/**
 * Web Worker プール。変換ジョブをキューイングして並列実行する。
 * Worker がデコードできない形式(HEIC on Chrome等)は
 * メインスレッドで JPEG にデコードしてから再投入する。
 */
export class ConvertPool {
  private workers: { worker: Worker; busy: boolean; current?: { id: number; job: Job } }[] = [];
  private queue: Job[] = [];
  private nextId = 1;

  constructor(size = defaultPoolSize()) {
    for (let i = 0; i < size; i++) {
      const worker = new Worker(new URL("./convert.worker.ts", import.meta.url));
      const slot: { worker: Worker; busy: boolean; current?: { id: number; job: Job } } = {
        worker,
        busy: false,
      };
      worker.onmessage = (e: MessageEvent<ConvertResponse>) => this.onMessage(slot, e.data);
      worker.onerror = (e) => {
        const job = slot.current?.job;
        slot.current = undefined;
        slot.busy = false;
        job?.reject(new Error(e.message || "変換処理が失敗しました"));
        this.pump();
      };
      this.workers.push(slot);
    }
  }

  convert(blob: Blob, options: ConvertOptions, withThumbnail = false): Promise<PoolResult> {
    return new Promise((resolve, reject) => {
      this.queue.push({ blob, options, withThumbnail, decodedOnMain: false, resolve, reject });
      this.pump();
    });
  }

  destroy() {
    this.workers.forEach((s) => s.worker.terminate());
    this.workers = [];
    this.queue.forEach((j) => j.reject(new Error("中断されました")));
    this.queue = [];
  }

  private pump() {
    for (const slot of this.workers) {
      if (slot.busy) continue;
      const job = this.queue.shift();
      if (!job) return;
      const id = this.nextId++;
      slot.busy = true;
      slot.current = { id, job };
      const req: ConvertRequest = {
        id,
        blob: job.blob,
        options: job.options,
        withThumbnail: job.withThumbnail,
      };
      slot.worker.postMessage(req);
    }
  }

  private async onMessage(
    slot: { worker: Worker; busy: boolean; current?: { id: number; job: Job } },
    msg: ConvertResponse,
  ) {
    const current = slot.current;
    if (!current || current.id !== msg.id) return;
    const job = current.job;
    slot.current = undefined;
    slot.busy = false;

    if (msg.kind === "result") {
      job.resolve({
        blob: msg.blob,
        width: msg.width,
        height: msg.height,
        quality: msg.quality,
        scale: msg.scale,
        thumb: msg.thumb,
      });
    } else if (msg.kind === "needs-main-decode") {
      if (job.decodedOnMain) {
        job.reject(new Error("この画像形式はデコードできませんでした"));
      } else {
        try {
          const decoded = await decodeHeicToJpeg(job.blob);
          this.queue.unshift({ ...job, blob: decoded, decodedOnMain: true });
        } catch (err) {
          job.reject(
            new Error(
              `HEICのデコードに失敗しました: ${err instanceof Error ? err.message : String(err)}`,
            ),
          );
        }
      }
    } else {
      job.reject(new Error(msg.message));
    }
    this.pump();
  }
}
