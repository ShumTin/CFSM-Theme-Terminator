#!/usr/bin/env bash
set -euo pipefail

root=$(git rev-parse --show-toplevel)
cd "$root"
test -s dist/index.html
test -d dist/assets
test "$(find dist -mindepth 1 -maxdepth 1 | wc -l)" -eq 2

# 直接读取触发提交的完整说明，包含正文。内容不会作为脚本执行。
message="$RUNNER_TEMP/terminator-message"
git log -1 --pretty=format:%B HEAD > "$message"
parents=()
remote=$(git ls-remote --heads origin refs/heads/dist)
if [[ -n "$remote" ]]; then
  git fetch --no-tags --depth=1 origin refs/heads/dist
  parents=(-p "$(git rev-parse FETCH_HEAD)")
fi

# 独立索引只收录产物目录，构建后源码检出和工作区保持不变。
export GIT_INDEX_FILE="$RUNNER_TEMP/terminator-dist-index"
export GIT_DIR="$(git rev-parse --absolute-git-dir)"
export GIT_WORK_TREE="$root/dist"
git read-tree --empty
git -C "$GIT_WORK_TREE" add -A -- .
tree=$(git write-tree)
test "$(git ls-tree --name-only "$tree")" = $'assets\nindex.html'
commit=$(git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit-tree "$tree" "${parents[@]}" -F "$message")
git push origin "$commit:refs/heads/dist"
