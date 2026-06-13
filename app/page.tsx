"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/upload");
  }, [router]);
  return (
    <main className="flex min-h-screen items-center justify-center text-gray-400">
      読み込み中…
    </main>
  );
}
