#!/usr/bin/env bash
# 上游同步：先确认自己这侧是绿的 → ff 合并 → 再跑一遍测试与前端构建。
# 用法：scripts/sync-upstream.sh [remote]（默认 upstream）
set -euo pipefail

cd "$(dirname "$0")/.."
UPSTREAM="${1:-upstream}"

git fetch "$UPSTREAM" --tags

behind=$(git rev-list --count HEAD.."$UPSTREAM/main")
ahead=$(git rev-list --count "$UPSTREAM/main"..HEAD)
head_sha=$(git rev-parse --short "$UPSTREAM/main")

echo "上游 $UPSTREAM/main = $head_sha（领先我们 $behind 个提交，我们领先 $ahead 个）"

if [ "$behind" -eq 0 ]; then
  echo "已是最新，无需合并。"
  exit 0
fi

echo "① 合并前先跑本仓库测试…"
( cd mail-worker && ./node_modules/.bin/vitest run )

echo "② ff 合并上游…"
if ! git merge --ff-only "$UPSTREAM/main"; then
  cat <<'TIP'

ff 合并失败：说明我们与上游在同一文件上有分叉。
按 doc/FORK.md §1 的流程处理：git rebase upstream/main，冲突文件参考 §6 的热点清单。
TIP
  exit 1
fi

echo "③ 合并后回归…"
( cd mail-worker && ./node_modules/.bin/vitest run )
pnpm --prefix mail-vue run build

echo "同步完成：$(git log --oneline -1)"
