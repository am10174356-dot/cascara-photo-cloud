import { OutputFormat } from "@/lib/convert/types";

export interface Origin {
  id: string;
  name: string;
  sort_order: number;
}

export interface Scene {
  id: string;
  name: string;
  kind: "work" | "subject";
  keywords: string[];
  sort_order: number;
}

export interface Photo {
  id: string;
  storage_path: string;
  thumb_path: string | null;
  original_filename: string;
  original_folder: string | null;
  output_format: OutputFormat;
  file_size: number;
  width: number | null;
  height: number | null;
  taken_at: string | null;
  taken_at_from_file: boolean;
  camera_label: string | null;
  lens: string | null;
  origin_id: string | null;
  scene_id: string | null;
  content_hash: string | null;
  exif: Record<string, unknown>;
  uploaded_by: string | null;
  created_at: string;
}

export const PHOTOS_BUCKET = "photos";
export const THUMBS_BUCKET = "thumbs";
/** Supabase free の Storage 無料枠 */
export const STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024;
