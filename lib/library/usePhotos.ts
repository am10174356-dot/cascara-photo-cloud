"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Photo, THUMBS_BUCKET } from "@/lib/supabase/types";

export function usePhotos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(isSupabaseConfigured);

  const reload = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("photos")
      .select("*")
      .order("taken_at", { ascending: false });
    const list = (data as Photo[]) ?? [];
    setPhotos(list);

    // サムネの署名付きURLをまとめて発行
    const thumbPaths = list.map((p) => p.thumb_path).filter(Boolean) as string[];
    if (thumbPaths.length) {
      const { data: signed } = await supabase.storage
        .from(THUMBS_BUCKET)
        .createSignedUrls(thumbPaths, 3600);
      const map: Record<string, string> = {};
      signed?.forEach((s) => {
        if (s.path && s.signedUrl) map[s.path] = s.signedUrl;
      });
      setThumbUrls(map);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // マウント時のデータ取得。setState はすべて await 後(非同期)に実行される
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  return { photos, thumbUrls, loading, reload, configured: isSupabaseConfigured };
}
