"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const redirect = params.get("redirect") || "/upload";

  // 既にログイン済みなら変換画面へ
  useEffect(() => {
    if (!isSupabaseConfigured) {
      router.replace("/upload");
      return;
    }
    createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (data.user) router.replace(redirect);
      });
  }, [router, redirect]);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    const supabase = createClient();
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push(redirect);
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) {
          router.push(redirect);
          router.refresh();
        } else {
          setInfo("確認メールを送信しました。メール内のリンクを開いてください。");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "認証に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
      <div className="rounded-2xl border p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-amber-800">Cascara Photo Cloud</h1>
        <p className="mt-1 text-sm text-gray-500">写真の変換・自動仕分けクラウド</p>

        <div className="mt-6 flex rounded-lg bg-gray-100 p-1 text-sm">
          <button
            onClick={() => setMode("signin")}
            className={`flex-1 rounded-md py-2 ${mode === "signin" ? "bg-white shadow font-medium" : "text-gray-500"}`}
          >
            ログイン
          </button>
          <button
            onClick={() => setMode("signup")}
            className={`flex-1 rounded-md py-2 ${mode === "signup" ? "bg-white shadow font-medium" : "text-gray-500"}`}
          >
            新規登録
          </button>
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">メールアドレス</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">パスワード</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2.5"
              placeholder="6文字以上"
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {info && <p className="text-sm text-emerald-600">{info}</p>}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-amber-600 py-3 font-bold text-white disabled:opacity-50 hover:bg-amber-700"
          >
            {busy ? "処理中…" : mode === "signin" ? "ログイン" : "登録する"}
          </button>
        </form>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
