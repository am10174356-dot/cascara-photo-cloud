#!/bin/zsh
# Cascara Photo Cloud をダブルクリックで起動するランチャー
# 初回「開発元を確認できません」と出たら、右クリック →「開く」を選択してください。

export PATH="$HOME/.local/bin:$PATH"
cd "$(dirname "$0")" || exit 1

echo "Cascara Photo Cloud を起動しています..."

# 依存パッケージが未インストールなら入れる
if [ ! -d node_modules ]; then
  echo "初回セットアップ中(数分かかります)..."
  npm install
fi

# 開発サーバーをバックグラウンドで起動
npm run dev &
SERVER_PID=$!

# ポート3000が立ち上がるまで待ってからブラウザを開く
echo "サーバーの起動を待っています..."
for i in {1..30}; do
  if curl -s -o /dev/null http://localhost:3000; then
    break
  fi
  sleep 1
done
open http://localhost:3000

echo ""
echo "ブラウザで http://localhost:3000 が開きました。"
echo "このウィンドウを閉じるか Control+C でアプリを終了します。"

# サーバーを前面で動かし続ける(ウィンドウを閉じると終了)
wait $SERVER_PID
