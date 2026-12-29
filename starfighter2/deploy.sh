#!/usr/bin/env bash
# ./deploy.sh               构建并预演，远端只读
# DRY_RUN=0 ./deploy.sh     正式发布并核对线上文件
# CHECK_ONLY=1 ./deploy.sh  只做本地检查
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

fail() { printf '部署中止：%s\n' "$*" >&2; exit 1; }
host="${REMOTE_HOST:-ubuntu@211.159.177.55}"
root=/www/wwwroot/g.ismayday.mobi
app="$root/starfighter2"
url=https://g.ismayday.mobi/starfighter2/
dry="${DRY_RUN-1}"
check="${CHECK_ONLY-0}"

# 共享站点。拒绝误用其他项目的环境变量，禁止切换到站点根或旧版游戏。
[[ "${REMOTE_ROOT-$root}" == "$root" && "${REMOTE_APP_DIR-$app}" == "$app" ]] ||
  fail '仅允许发布到 g.ismayday.mobi/starfighter2/'
[[ "${SITE_URL-$url}" == "$url" && "${VITE_BASE_PATH-/starfighter2/}" == /starfighter2/ ]] ||
  fail '站点地址或构建路径不匹配'
[[ "$host" =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.@-]*$ ]] || fail 'REMOTE_HOST 无效'
[[ "$dry" =~ ^[01]$ && "$check" =~ ^[01]$ ]] || fail 'DRY_RUN 和 CHECK_ONLY 只能为 0 或 1'
[[ ! -L dist ]] || fail 'dist 不能是符号链接'

echo "==> Star Fighter 2  $url  DRY_RUN=$dry  CHECK_ONLY=$check"
if [[ ! -x node_modules/.bin/vite ]]; then npm ci --include=dev; fi
npm run lint
npm test
npm run build
# A release may pin the approved build before any remote writes.
if [[ -n "${SF2_MANIFEST:-}" ]]; then
  shasum -a 256 -c "$SF2_MANIFEST"
  diff -u <(cut -c67- "$SF2_MANIFEST") <(find dist -type f | LC_ALL=C sort)
fi
cd dist
resources=(assets/*.js assets/*.css assets/*.glb assets/*.webp assets/bwv847-*.mp3 assets/sf2-{ring,rift,corona}-*.m4a replays/{i1,i2,locker,pressure}.json)
files=("${resources[@]}" index.html)
for file in "${files[@]}"; do
  [[ -s "$file" && -f "$file" && ! -L "$file" ]] || fail "构建产物缺失或无效 $file"
done
# Reject unexpected output before any network activity, including on local checks.
node --input-type=module - "${files[@]}" <<'NODE'
import { readdirSync } from 'node:fs'
const allowed = new Set(process.argv.slice(2))
for (const entry of readdirSync('.', { recursive: true, withFileTypes: true })) {
  if (entry.isDirectory()) continue
  const file = (entry.parentPath + '/' + entry.name).replace(/^\.\//, '')
  if (!allowed.has(file)) throw Error('构建产物未列入发布清单 ' + file)
}
NODE
# Keep HTTP-only sidecars outside dist. Android packages the original GLBs once.
transfer="$(mktemp -d "${TMPDIR:-/tmp}/sf2-web.XXXXXXXX")"
trap 'rm -rf "$transfer"' EXIT
mkdir "$transfer/assets"
sidecars=()
for model in assets/*.glb; do
  gzip -9 -n -c "$model" > "$transfer/$model.gz"
  gzip -dc "$transfer/$model.gz" | cmp -s - "$model" || fail "模型压缩校验失败 $model"
  touch -r "$model" "$transfer/$model.gz"
  sidecars+=("$model.gz")
done
[[ "$check" == 0 ]] || { echo '本地检查通过'; exit 0; }

ssh_args=(-o BatchMode=yes -o ConnectTimeout=12)
remote() { ssh "${ssh_args[@]}" "$host" "$@"; }
# 首次预演允许目录尚未创建。已有目录不得通过链接指向其他应用。
remote "set -eu
  test -d '$root'
  for d in '$app' '$app/assets' '$app/replays'; do
    test ! -L \"\$d\"
    test ! -e \"\$d\" || test -d \"\$d\"
  done
  if [ '$dry' = 0 ]; then sudo -n install -d -o www -g www -m 755 '$app'; fi"

# 仅传构建清单。保留旧哈希资源，避免已缓存的入口在更新时失效。
flags=(-azR --checksum --itemize-changes --chown=www:www --chmod=D755,F644
       --rsync-path='sudo -n rsync' -e "ssh ${ssh_args[*]}")
if [[ "$dry" == 1 ]]; then
  rsync "${flags[@]}" --dry-run "${files[@]}" "$host:$app/"
  (cd "$transfer" && rsync "${flags[@]}" --dry-run "${sidecars[@]}" "$host:$app/")
  echo '预演完成。正式发布请运行 DRY_RUN=0 ./deploy.sh'
  exit 0
fi

echo "==> 上传资源，最后切换入口 $host:$app/"
rsync "${flags[@]}" "${resources[@]}" "$host:$app/"
(cd "$transfer" && rsync "${flags[@]}" "${sidecars[@]}" "$host:$app/")
# Verify transfer negotiation and the decoded content before switching the entry point.
for file in assets/*.glb assets/*.m4a; do
  curl -fsS --compressed -H 'Accept-Encoding: gzip' -D "$transfer/headers" --max-time 60 --retry 2 "$url$file" |
    cmp -s - "$file" || fail "线上资源与本地不一致 $file"
  if [[ "$file" == *.glb ]]; then
    grep -iq '^content-encoding: gzip' "$transfer/headers" || fail "GLB 未启用 gzip $file"
    grep -iq '^vary: .*accept-encoding' "$transfer/headers" || fail "GLB 缺少 Vary $file"
  else
    grep -iq '^content-type: audio/mp4' "$transfer/headers" || fail "M4A 类型不符 $file"
  fi
done
rsync "${flags[@]}" index.html "$host:$app/"

echo '==> 核对服务器文件和 HTTPS 响应'
node - "${files[@]}" <<'NODE' | remote "cd '$app' && md5sum --check -"
const fs = require('node:fs')
const {createHash} = require('node:crypto')
for (const file of process.argv.slice(2)) {
  console.log(createHash('md5').update(fs.readFileSync(file)).digest('hex') + '  ' + file)
}
NODE
for file in "${files[@]}"; do
  # The transfer checks above already compared these resources over HTTPS.
  if [[ "$file" == *.glb || "$file" == *.m4a ]]; then continue; fi
  path="$file"
  [[ "$file" != index.html ]] || path=''
  curl -fsS --compressed --max-time 60 --retry 2 "$url$path" | cmp -s - "$file" ||
    fail "线上内容与本地不一致 $url$path"
done
echo "发布完成 $url"
