#!/usr/bin/env bash
# ./deploy.sh               检查并预演，远端只读
# DRY_RUN=0 ./deploy.sh     正式发布并核对线上文件
# CHECK_ONLY=1 ./deploy.sh  只做本地检查
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

fail() { printf '部署中止：%s\n' "$*" >&2; exit 1; }
host="${REMOTE_HOST:-ubuntu@211.159.177.55}"
root=/www/wwwroot/g.ismayday.mobi
app="$root/apk"
url=https://g.ismayday.mobi/apk/
dry="${DRY_RUN-1}"
check="${CHECK_ONLY-0}"

# 共享站点：目标写死，拒绝被其他项目的环境变量带偏
[[ "${REMOTE_ROOT-$root}" == "$root" && "${REMOTE_APP_DIR-$app}" == "$app" ]] || fail '仅允许发布到 g.ismayday.mobi/apk/'
[[ "$host" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.@-]*$ ]] || fail 'REMOTE_HOST 无效'
[[ "$dry" =~ ^[01]$ && "$check" =~ ^[01]$ ]] || fail 'DRY_RUN 和 CHECK_ONLY 只能为 0 或 1'

echo "==> 安卓 App 首页  $url  DRY_RUN=$dry  CHECK_ONLY=$check"
resources=(assets/*.webp assets/*.jpg assets/*.woff assets/Inter-OFL.txt)
files=("${resources[@]}" index.html)
for file in "${files[@]}"; do
  [[ -s "$file" && -f "$file" && ! -L "$file" ]] || fail "文件缺失或无效 $file"
done
[[ "$(find assets -type f ! -name .DS_Store | wc -l | tr -d ' ')" == "${#resources[@]}" ]] || fail 'assets 里有未列入清单的文件'
# 页面引用的素材都要存在，素材也都要被引用
used="$(grep -oE 'assets/[A-Za-z0-9._-]+' index.html | LC_ALL=C sort -u)"
have="$(printf '%s\n' "${resources[@]}" | grep -v 'Inter-OFL.txt' | LC_ALL=C sort -u)"
diff <(echo "$used") <(echo "$have") || fail '页面引用与 assets 不一致'
[[ "$check" == 0 ]] || { echo '本地检查通过'; exit 0; }

ssh_args=(-o BatchMode=yes -o ConnectTimeout=12)
remote() { ssh "${ssh_args[@]}" "$host" "$@"; }
remote "set -eu
  test -d '$root'
  for d in '$app' '$app/assets'; do
    test ! -L \"\$d\"
    test ! -e \"\$d\" || test -d \"\$d\"
  done
  if [ '$dry' = 0 ]; then sudo -n install -d -o www -g www -m 755 '$app'; fi"

# 只传清单内文件，不用 --delete。换图请换文件名，图片在服务器上缓存 30 天
flags=(-azR --checksum --itemize-changes --chown=www:www --chmod=D755,F644
       --rsync-path='sudo -n rsync' -e "ssh ${ssh_args[*]}")
if [[ "$dry" == 1 ]]; then
  rsync "${flags[@]}" --dry-run "${files[@]}" "$host:$app/"
  echo '预演完成。正式发布请运行 DRY_RUN=0 ./deploy.sh'
  exit 0
fi

echo "==> 上传素材，最后切换入口 $host:$app/"
rsync "${flags[@]}" "${resources[@]}" "$host:$app/"
rsync "${flags[@]}" index.html "$host:$app/"

echo '==> 核对服务器文件和 HTTPS 响应'
node - "${files[@]}" <<'NODE' | remote "cd '$app' && md5sum --quiet --check -"
const fs = require('node:fs')
const {createHash} = require('node:crypto')
for (const file of process.argv.slice(2)) {
  console.log(createHash('md5').update(fs.readFileSync(file)).digest('hex') + '  ' + file)
}
NODE
for file in "${files[@]}"; do
  path="$file"
  [[ "$file" != index.html ]] || path=''
  curl -fsS --compressed --max-time 60 --retry 2 "$url$path" | cmp -s - "$file" || fail "线上内容与本地不一致 $url$path"
done
echo "发布完成 $url"
