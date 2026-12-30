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
landing=(assets/*.webp assets/*.jpg assets/*.woff assets/Inter-OFL.txt)
promo=(wastefire/assets/*.{webp,svg,jpg,png,woff} wastefire/assets/ChakraPetch-OFL.txt)
resources=("${landing[@]}" "${promo[@]}")
pages=(wastefire/zh/index.html wastefire/en/index.html wastefire/index.html index.html)
packages=(*.apk)
files=("${resources[@]}" "${packages[@]}" "${pages[@]}")
for file in "${files[@]}"; do
  [[ -s "$file" && -f "$file" && ! -L "$file" ]] || fail "文件缺失或无效 $file"
done
[[ "$(find assets wastefire/assets -type f ! -name .DS_Store | wc -l | tr -d ' ')" == "${#resources[@]}" ]] || fail 'assets 里有未列入清单的文件'
node wastefire/build.mjs --check || fail '宣传页不是最新，请先运行 node wastefire/build.mjs'
# 页面引用的素材都要存在，素材也都要被引用
used="$(grep -oE 'assets/[A-Za-z0-9._-]+' index.html | LC_ALL=C sort -u)"
have="$(printf '%s\n' "${landing[@]}" | grep -v 'Inter-OFL.txt' | LC_ALL=C sort -u)"
diff <(echo "$used") <(echo "$have") || fail '页面引用与 assets 不一致'
used="$(grep -ohE 'assets/[A-Za-z0-9._-]+' wastefire/index.html wastefire/{zh,en}/index.html | LC_ALL=C sort -u)"
diff <(echo "$used") <(printf '%s\n' "${promo[@]#wastefire/}" | LC_ALL=C sort -u) || fail '宣传页引用与 wastefire/assets 不一致'
# 安装包不入库。packages.sha256 记录核验过签名的正式包，文件、清单和下载链接必须一致
shasum -a 256 --quiet -c packages.sha256 || fail '安装包与 packages.sha256 不一致'
diff <(cut -c67- packages.sha256) <(printf '%s\n' "${packages[@]}" | LC_ALL=C sort) || fail '安装包与清单不一致'
diff <(cut -c67- packages.sha256) <(grep -oE 'href="[^"/]+\.apk"' index.html | cut -d'"' -f2 | LC_ALL=C sort -u) || fail '下载链接与清单不一致'
for link in $(grep -ohE 'href="\.\./\.\./[^"/]+\.apk"' wastefire/{zh,en}/index.html | cut -d'"' -f2 | sort -u); do
  [[ -s "wastefire/zh/$link" ]] || fail "宣传页的安装包不存在 $link"
done
[[ "$check" == 0 ]] || { echo '本地检查通过'; exit 0; }

ssh_args=(-o BatchMode=yes -o ConnectTimeout=12)
remote() { ssh "${ssh_args[@]}" "$host" "$@"; }
remote "set -eu
  test -d '$root'
  for d in '$app' '$app/assets' '$app/wastefire' '$app/wastefire/assets' '$app/wastefire/zh' '$app/wastefire/en'; do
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

echo "==> 上传素材和安装包，最后切换入口 $host:$app/"
rsync "${flags[@]}" "${resources[@]}" "${packages[@]}" "$host:$app/"
rsync "${flags[@]}" "${pages[@]}" "$host:$app/"

echo '==> 核对服务器文件和 HTTPS 响应'
node - "${files[@]}" <<'NODE' | remote "cd '$app' && md5sum --quiet --check -"
const fs = require('node:fs')
const {createHash} = require('node:crypto')
for (const file of process.argv.slice(2)) {
  console.log(createHash('md5').update(fs.readFileSync(file)).digest('hex') + '  ' + file)
}
NODE
tmp="$(mktemp -d "${TMPDIR:-/tmp}/apk-web.XXXXXXXX")"
trap 'rm -rf "$tmp"' EXIT
gets=()
for file in "${pages[@]}"; do gets+=(-o "$tmp/$file" "$url${file%index.html}"); done
for file in "${resources[@]}"; do gets+=(-o "$tmp/$file" "$url$file"); done
curl -fsS --compressed --parallel --parallel-max 6 --create-dirs --max-time 60 --retry 2 "${gets[@]}" || fail '线上文件无法访问'
for file in "${resources[@]}" "${pages[@]}"; do
  cmp -s "$tmp/$file" "$file" || fail "线上内容与本地不一致 $url$file"
done
# 安装包内容已由服务器端 md5 核对。这里只查能否访问和大小，不为每次改页面重下
for file in "${packages[@]}"; do
  size="$(curl -fsSI --max-time 20 --retry 2 "$url$file" | tr -d '\r' | awk 'tolower($1)=="content-length:"{n=$2} END{print n}')"
  [[ "$size" == "$(wc -c < "$file" | tr -d ' ')" ]] || fail "线上安装包大小不符 $url$file"
done
echo "发布完成 $url"
