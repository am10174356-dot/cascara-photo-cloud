"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const LINKS = [
  { href: "/upload", label: "変換" },
  { href: "/library", label: "ライブラリ" },
  { href: "/settings", label: "設定" },
];

export function AppNav({ email }: { email?: string | null }) {
  const pathname = usePathname();
  const router = useRouter();

  const signOut = async () => {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <header className="border-b bg-white">
      <nav className="mx-auto flex max-w-5xl items-center gap-1 px-6 py-3">
        <Link href="/upload" className="mr-4 font-bold text-amber-800">
          Cascara Photo Cloud
        </Link>
        {LINKS.map((l) => {
          const active = pathname === l.href || pathname.startsWith(l.href + "/");
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                active ? "bg-amber-100 font-medium text-amber-800" : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
        <div className="ml-auto flex items-center gap-3">
          {email && <span className="hidden text-xs text-gray-400 sm:inline">{email}</span>}
          <button
            onClick={signOut}
            className="rounded-lg px-3 py-1.5 text-sm text-gray-500 hover:bg-gray-100"
          >
            ログアウト
          </button>
        </div>
      </nav>
    </header>
  );
}
