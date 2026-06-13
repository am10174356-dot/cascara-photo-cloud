import type { NextConfig } from "next";

// GitHub Pages は静的サイト専用のため output: "export" で書き出す。
// プロジェクトサイトは https://<user>.github.io/<repo>/ で配信されるため、
// basePath をリポジトリ名に合わせる(GitHub Actions が NEXT_PUBLIC_BASE_PATH を渡す)。
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  basePath: basePath || undefined,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
};

export default nextConfig;
