# Cascara Photo Cloud

🌐 **公開URL: https://am10174356-dot.github.io/cascara-photo-cloud/**
(main ブランチへ push すると GitHub Actions が自動で再デプロイします)

FROM CASCARA 向けの **画像変換・自動仕分けクラウドアプリ**。
写真をブラウザ上で任意のファイルサイズ・形式・寸法に変換し、クラウド(Supabase)へ
「産地 ▶ シーン ▶ 撮影日 ▶ カメラ ▶ ファイル形式」の階層で自動仕分け保存します。
ログインすればどの端末からでも同じライブラリを共有できます。

## 主な機能

- **変換**: JPEG / PNG / HEIC / WebP / **PDF** / **RAW** を入力 → JPEG / PNG / WebP で出力
  - **上限ファイルサイズ指定**(1MB/2MB/5MB プリセット + 自由入力)で品質を自動調整
  - 長辺ピクセル数の指定、縦横比(1:1 / 4:3 / 3:2 / 16:9)の中央切り抜き
  - **PDF** は各ページを画像に変換(複数ページは自動で連番)
  - **RAW**(CR2/CR3/NEF/ARW/DNG/RAF 等)は埋め込みの高解像度プレビューを抽出して変換
    (現像処理ではなくカメラ生成プレビューを使用。Web/SNS 用途には十分な画質)
  - 変換はすべて**ブラウザ内**(Web Worker)で実行。元ファイルはクラウドに送られません
- **一括処理**: 複数ファイル選択・フォルダごと(ドラッグ&ドロップ対応)の一斉変換
- **自動仕分け**: 元ファイルの EXIF(撮影日・カメラ)とフォルダ/ファイル名のキーワードから
  シーンを自動提案。産地は選択式
- **ライブラリ**: 仮想フォルダツリーで閲覧、サムネイルグリッド、複数選択
- **ダウンロード/エクスポート**: 複数選択 → 仕分け階層を保った ZIP(300MB超は自動分割)
- **ログイン**: メール+パスワード認証で端末間データ共有(チーム共有ワークスペース)

## ローカル開発

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # 本番ビルド
npm run test     # ユニットテスト(変換アルゴリズム・仕分けロジック)
```

> Supabase 環境変数が未設定の場合は、**ログイン不要のローカル変換モード**で起動します
> (変換とダウンロードのみ。クラウド保存・ライブラリ・設定は無効)。

## クラウド(Supabase)のセットアップ

無料枠(Supabase free + Vercel free)で運用できます。

### 1. Supabase プロジェクト作成
1. [supabase.com](https://supabase.com) でプロジェクトを新規作成
2. **SQL Editor** で [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) を貼り付けて実行
   - テーブル(profiles / origins / scenes / photos)、RLS、Storage バケット(photos / thumbs)、
     初期データ(産地・シーン)が作成されます

### 2. 環境変数
`.env.example` を `.env.local` にコピーし、Supabase の **Settings → API** から値を設定:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

### 3. 招待制にする(部外者の登録を防ぐ)
Supabase の **Authentication → Providers → Email** で **Enable Sign Ups を OFF**。
メンバーは **Authentication → Users → Add user** から招待します。

### 4. デプロイ(GitHub Pages)
本アプリは静的書き出し(`output: "export"`)に対応しており、**GitHub Pages で無料公開**できます。
`.github/workflows/deploy.yml` を同梱しているので、main ブランチに push すると自動でビルド・公開されます。

1. このリポジトリを GitHub に push(public リポジトリ推奨)
2. リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に設定
3. (クラウドを使う場合)**Settings → Secrets and variables → Actions** に
   `NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_ANON_KEY` を登録
4. main に push → Actions が走り、`https://<ユーザー名>.github.io/<リポジトリ名>/` で公開
5. 発行された URL をチームで共有

> 静的サイトのため認証ガードはブラウザ側で行います(データ保護は Supabase の RLS が担保)。
> サブパス配信に対応するため、ビルド時に `NEXT_PUBLIC_BASE_PATH=/<リポジトリ名>` が
> 自動で設定されます(ワークフロー内で処理)。

#### 代替: Vercel
サーバー機能を使いたくなった場合は Vercel でも公開できます。リポジトリをインポートし、
同じ環境変数を設定するだけです(その場合は `next.config.ts` の `output: "export"` を外します)。

## 仕分けフォルダ構造(ライブラリのツリー表示)

```
産地(設定画面で登録)
└── シーン(収穫 / 乾燥 / カスカラ …)
    └── 撮影日(2026-06-10)
        └── カメラ(Canon EOS R5 / カメラ不明)
            └── 形式(JPEG / PNG / WebP)
```

仕分け情報は **DB のメタデータ**として保持し(Storage 上はフラット)、産地・シーンは
ライブラリ画面から後から一括変更できます。ZIP エクスポート時はこの階層を再現します。

## 無料枠の制約と注意

| 項目 | 制約 | 対策 |
|---|---|---|
| Supabase Storage | 1GB | 変換済みのみ保存・サムネ表示・上限サイズ既定1MB・設定画面の容量メーター |
| Supabase 一時停止 | 1週間未アクセスで停止 | 定期的にアクセス、または有料プラン |
| メール送信 | 数通/時 | パスワード認証+招待制で回避 |
| HEIC | ブラウザ非対応時あり | ネイティブ→WASM の2段デコード。失敗時はスキップ |

## 技術スタック

Next.js 16 (App Router) / TypeScript / Tailwind CSS / Supabase (Auth・Postgres・Storage) /
exifr (EXIF) / heic-to (HEIC) / jszip (ZIP)。

変換ロジック・仕分けロジックは既存のローカルアプリ `photo-sorter`(Python)から移植しています
(`lib/sorter/`, `lib/convert/`)。
