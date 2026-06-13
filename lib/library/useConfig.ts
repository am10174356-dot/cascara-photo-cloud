"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Origin, Scene } from "@/lib/supabase/types";

/** 産地・シーンを Supabase から読み込むフック */
export function useConfig() {
  const [origins, setOrigins] = useState<Origin[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  const reload = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const supabase = createClient();
    const [o, s] = await Promise.all([
      supabase.from("origins").select("*").order("sort_order"),
      supabase.from("scenes").select("*").order("sort_order"),
    ]);
    if (o.data) setOrigins(o.data as Origin[]);
    if (s.data) setScenes(s.data as Scene[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    // マウント時のデータ取得。setState はすべて await 後(非同期)に実行される
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  return { origins, scenes, loading, reload, configured: isSupabaseConfigured };
}

/** シーン名 → keywords の辞書(suggestScene 用) */
export function sceneKeywords(scenes: Scene[]): Record<string, string[]> {
  return Object.fromEntries(scenes.map((s) => [s.name, s.keywords]));
}
