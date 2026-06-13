import { SupabaseClient } from "@supabase/supabase-js";
import { EXTENSIONS, OutputFormat } from "@/lib/convert/types";
import { PHOTOS_BUCKET, THUMBS_BUCKET } from "@/lib/supabase/types";
import { PhotoMeta } from "@/lib/exif/extract";
import { cameraLabel } from "@/lib/sorter/cameraLabel";

export interface SaveInput {
  blob: Blob;
  thumb?: Blob;
  format: OutputFormat;
  width: number;
  height: number;
  originalFilename: string;
  originalFolder: string | null;
  meta: PhotoMeta | null;
  contentHash: string | null;
  originId: string | null;
  sceneId: string | null;
}

/** content_hash で重複チェック(既存なら true) */
export async function isDuplicate(
  supabase: SupabaseClient,
  hash: string | null,
): Promise<boolean> {
  if (!hash) return false;
  const { data } = await supabase
    .from("photos")
    .select("id")
    .eq("content_hash", hash)
    .limit(1);
  return !!data && data.length > 0;
}

/** Storage へ本体+サムネを保存し、photos 行を INSERT。失敗時は Storage をロールバック */
export async function savePhoto(supabase: SupabaseClient, input: SaveInput): Promise<void> {
  const id = crypto.randomUUID();
  const ext = EXTENSIONS[input.format];
  const storagePath = `${id}${ext}`;
  const thumbPath = input.thumb ? `${id}.webp` : null;

  const up = await supabase.storage.from(PHOTOS_BUCKET).upload(storagePath, input.blob, {
    contentType: input.blob.type,
    upsert: false,
  });
  if (up.error) throw new Error(`本体のアップロードに失敗: ${up.error.message}`);

  if (input.thumb && thumbPath) {
    const upt = await supabase.storage.from(THUMBS_BUCKET).upload(thumbPath, input.thumb, {
      contentType: "image/webp",
      upsert: false,
    });
    if (upt.error) {
      await supabase.storage.from(PHOTOS_BUCKET).remove([storagePath]);
      throw new Error(`サムネイルのアップロードに失敗: ${upt.error.message}`);
    }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const ins = await supabase.from("photos").insert({
    id,
    storage_path: storagePath,
    thumb_path: thumbPath,
    original_filename: input.originalFilename,
    original_folder: input.originalFolder,
    output_format: input.format,
    file_size: input.blob.size,
    width: input.width,
    height: input.height,
    taken_at: input.meta?.takenAt?.toISOString() ?? null,
    taken_at_from_file: input.meta?.takenAtFromFile ?? false,
    camera_label: cameraLabel(input.meta?.make, input.meta?.model),
    lens: input.meta?.lens ?? null,
    origin_id: input.originId,
    scene_id: input.sceneId,
    content_hash: input.contentHash,
    uploaded_by: user?.id ?? null,
  });

  if (ins.error) {
    await supabase.storage.from(PHOTOS_BUCKET).remove([storagePath]);
    if (thumbPath) await supabase.storage.from(THUMBS_BUCKET).remove([thumbPath]);
    throw new Error(`データ登録に失敗: ${ins.error.message}`);
  }
}

/** 元ファイルの SHA-256 を計算 */
export async function sha256(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
