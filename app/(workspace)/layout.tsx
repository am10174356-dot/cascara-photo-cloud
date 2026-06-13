"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

// 静的書き出し(GitHub Pages)ではサーバー認証が使えないため、
// 認証ガードをクライアント側で行う。未ログインなら /login へ。
// Supabase 未設定時はローカル変換モードとしてそのまま表示する。
export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        router.replace("/login");
        return;
      }
      setEmail(data.user.email ?? null);
      setReady(true);
    });
  }, [router]);

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center text-gray-400">
        読み込み中…
      </main>
    );
  }

  return (
    <>
      <AppNav email={email} />
      {children}
    </>
  );
}
