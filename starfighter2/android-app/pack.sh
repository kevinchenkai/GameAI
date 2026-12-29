#!/usr/bin/env bash
# ./pack.sh --web starfighter2-v2.0 --type perf
# 从指定提交重建 H5，校验后打成 APK。不使用现有 dist/，不推送、不上传、不部署。
# --web worktree 改用工作区里未提交的 H5，只能打 debug 和 perf 测试包。
# --type release 只接受 H5 发布标签，并从钥匙串读取签名密码，系统会弹窗请你确认。
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
here="$PWD"
fail() { printf '打包中止：%s\n' "$*" >&2; exit 1; }
step() { printf '\n==> %s\n' "$*"; }
# H5 发布标签的版本和清单名。starfighter2-v2.0 对应 V2.0，旧式 starfighter2-m1-v1.4 对应 M1.4，首版的清单叫 M1。
release_tag() {
  [[ "$1" =~ ^starfighter2-(m[0-9]+-)?v([0-9.]+)$ ]] || return 1
  tag_version="${BASH_REMATCH[2]}"
  tag_manifest="V$tag_version"
  [[ -z "${BASH_REMATCH[1]-}" ]] || tag_manifest="M$tag_version"
  [[ "$tag_manifest" != M1.0 ]] || tag_manifest=M1
}

web='' type=''
while (($#)); do
  [[ $# -ge 2 ]] || fail "$1 后面缺少值"
  case "$1" in
    --web) web="$2" ;;
    --type) type="$2" ;;
    *) fail "未知参数 $1" ;;
  esac
  shift 2
done
[[ -n "$web" ]] || fail '缺少 --web <标签、提交或 worktree>'
[[ "$type" =~ ^(debug|perf|release)$ ]] || fail '--type 只能是 debug、perf 或 release'
name="$(node -p 'require("./version.json").versionName')"
code="$(node -p 'require("./version.json").versionCode')"
if [[ "$type" == release ]]; then
  release_tag "$web" && git show-ref --verify --quiet "refs/tags/$web" ||
    fail 'release 只接受 H5 发布标签，例如 starfighter2-v2.0'
  [[ "$name" == "$tag_version-b"* ]] || fail "version.json 的 $name 与 $web 不是同一个版本"
fi

export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
[[ -x "$JAVA_HOME/bin/java" ]] || fail "找不到 JDK：$JAVA_HOME"
[[ -d "$ANDROID_HOME/platforms" ]] || fail "找不到 Android SDK：$ANDROID_HOME"

# www/、生成的配置和 Gradle 输出都是共用的，同一时间只能有一次打包。进程已退出的旧锁会自动失效。
shlock -f "$here/.pack.lock" -p $$ || fail '另一次打包正在进行'
tmp=''
trap 'rm -rf "$tmp" "$here/.pack.lock"' EXIT
tmp="$(mktemp -d "${TMPDIR:-/tmp}/sf2-apk.XXXXXX")"

hashes() { (cd "$1" && find . -type f | LC_ALL=C sort | while IFS= read -r f; do shasum -a 256 "$f"; done); }
no_links() { local links; links="$(find "$@" -type l)"; [[ -z "$links" ]] || fail "不接受符号链接：$links"; }
# 会入库的壳文件，不含说明文档。开始和结束各算一次，中途有人改动就作废。
shell_digest() {
  git ls-files -coz --exclude-standard -- . ':!*.md' |
    while IFS= read -r -d '' f; do [[ ! -e "$f" ]] || printf '%s\0' "$f"; done | xargs -0 shasum -a 256 | shasum -a 256 | cut -c1-64
}

repo="$(git rev-parse --show-toplevel)"
if [[ "$web" == worktree ]]; then
  commit="$(git rev-parse HEAD)"
else
  commit="$(git rev-parse --verify --quiet "$web^{commit}")" || fail "找不到提交 $web"
fi
shell_commit="$(git rev-parse HEAD)"
dirty="$(git status --porcelain -- .)"
[[ -z "$dirty" ]] || shell_commit+='-dirty'
[[ -z "$dirty" || "$type" != release ]] || fail "release 要求 android-app/ 没有未提交的改动：
$dirty"
no_links android/app/src
shell_before="$(shell_digest)"
tools="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"

# 先确认密钥可用，再开始构建。密码只传给 keytool 和 apksigner，不经过 Gradle。
pw='' want_cert=''
if [[ "$type" == release ]]; then
  step '读取签名密钥'
  keystore="${SF2_KEYSTORE:-$HOME/Keys/starfighter2-android/release.p12}"
  [[ -f signing.sha256 && -f "$keystore" ]] || fail "缺少 signing.sha256 或 $keystore，见 README 的“正式签名”"
  want_cert="$(<signing.sha256)"
  [[ "$want_cert" =~ ^[0-9a-f]{64}$ ]] || fail 'signing.sha256 内容无效'
  echo '系统会弹窗询问是否允许读取密码，请输入 Mac 登录密码并点“允许”。'
  pw="$(security find-generic-password -a starfighter2 -s starfighter2-android-key -w)" || fail '没有从钥匙串取得密码'
  cert="$(SF2_PW="$pw" "$JAVA_HOME/bin/keytool" -exportcert -keystore "$keystore" -alias starfighter2 -storepass:env SF2_PW 2>/dev/null |
    shasum -a 256 | cut -c1-64)" || fail '打不开密钥，密码或文件不对'
  [[ "$cert" == "$want_cert" ]] || fail "密钥指纹 $cert 与 signing.sha256 不一致"
  echo "指纹一致 $cert"
fi

step "重建 H5  $web  $commit"
mkdir "$tmp/h5"
label="${commit:0:8}"
source="$commit"
if [[ "$web" == worktree ]]; then
  (cd "$repo/starfighter2" && git ls-files -coz --exclude-standard -- . ':!android-app' |
    while IFS= read -r -d '' f; do [[ ! -e "$f" && ! -L "$f" ]] || printf '%s\0' "$f"; done | tar -cf - --null -T -) | tar -xf - -C "$tmp/h5"
  digest="$(hashes "$tmp/h5" | grep -vE ' \./(docs|tests|\.checks)/' | shasum -a 256 | cut -c1-64)"
  label="dirty-${digest:0:8}"
  source+="+未提交改动 源码摘要 $digest"
else
  git -C "$repo" archive "$commit:starfighter2" | tar -xf - -C "$tmp/h5"
fi
no_links "$tmp/h5"
npm ls >/dev/null 2>&1 || npm ci --no-audit --no-fund
(cd "$tmp/h5" && CHECK_ONLY=1 ./deploy.sh) >"$tmp/h5.log" 2>&1 || { tail -60 "$tmp/h5.log"; fail 'H5 检查或构建未通过'; }
grep -E 'Tests |本地检查通过' "$tmp/h5.log" || true

# 与 deploy.sh 发布的文件范围相同。Vite 会原样复制 public/，多出来的文件不能进包。
dist="$tmp/h5/dist"
no_links "$dist"
hashes "$dist" >"$tmp/web.sha256"
extra="$(sed 's/^[0-9a-f]*  //' "$tmp/web.sha256" | grep -vE '^\./(index\.html|assets/[^/]+\.(js|css|glb|webp)|assets/bwv847-[^/]+\.mp3|assets/sf2-(ring|rift|corona)-[^/]+\.(mp3|m4a)|replays/(i1|i2|locker|pressure)\.json)$' || true)"
[[ -z "$extra" ]] || fail "H5 产物里有发布范围以外的文件：$extra"

# 与仓库里的发布清单比对。指定的提交带发布标签时必须一致。
matches() { [[ "$(grep -c . "$1")" == "$(grep -c . "$tmp/web.sha256")" ]] && (cd "$tmp/h5" && shasum -a 256 --status -c "$1" 2>/dev/null); }
known=''
for manifest in "$tmp"/h5/docs/releases/*.sha256; do
  if matches "$manifest"; then known="$(basename "$manifest" .sha256)"; fi
done
if [[ "$web" != worktree ]]; then
  tags="$(git tag --points-at "$commit")"
  while IFS= read -r tag; do
    release_tag "$tag" || continue
    [[ "$known" == "$tag_manifest" ]] || fail "$tag 的产物与发布清单 $tag_manifest 不一致，或清单缺失"
  done <<<"$tags"
fi
if [[ -n "$known" ]]; then echo "与发布清单 $known 逐字节一致，共 $(grep -c . "$tmp/web.sha256") 个文件"
else echo '没有对应的发布清单，仅记录本次哈希'; fi

step '契约检查'
rm -rf www
cp -R "$dist" www
node contract.mjs www
[[ ! -e www/webview.html ]] || fail 'H5 产物已有同名的 webview.html'
cp webview.html www/

step "同步并构建 $type"
# cap sync 复制失败时只打印错误，退出码仍是 0。先删掉上次的结果，旧文件就不会混进来。
assets=android/app/src/main/assets
perf_config=android/app/src/perf/assets/capacitor.config.json
rm -rf "$assets/public"
rm -f "$assets/capacitor.config.json" "$assets/capacitor.plugins.json" "$perf_config"
npx cap sync android >"$tmp/sync.log" 2>&1 || { cat "$tmp/sync.log"; fail 'cap sync 失败'; }
for f in public/index.html capacitor.config.json capacitor.plugins.json; do
  [[ -s "$assets/$f" ]] || { cat "$tmp/sync.log"; fail "同步没有生成 $f"; }
done
# 本次应有的配置：入库的那份，perf 另加启动参数。解包后与包内的比对。
node -e '
  const fs = require("node:fs"), [type, to] = process.argv.slice(1)
  const config = JSON.parse(fs.readFileSync("capacitor.config.json", "utf8"))
  for (const key of ["url", "allowNavigation", "cleartext", "hostname", "androidScheme", "appStartPath"])
    if (key in config.server) throw Error("capacitor.config.json 不应设置 server." + key)
  for (const key of ["webContentsDebuggingEnabled", "loggingBehavior", "allowMixedContent"])
    if (key in config || key in config.android) throw Error("capacitor.config.json 不应设置 " + key)
  if (type === "perf") config.server.appStartPath = "/?perf=1"
  fs.writeFileSync(to, JSON.stringify(config, null, 2) + "\n")
' "$type" "$tmp/config.json"
if [[ "$type" == perf ]]; then
  mkdir -p "$(dirname "$perf_config")"
  cp "$tmp/config.json" "$perf_config"
fi
rm -rf "android/app/build/outputs/apk/$type"
task="assemble$(tr '[:lower:]' '[:upper:]' <<<"${type:0:1}")${type:1}"
(cd android && ./gradlew --console=plain ":app:$task")
unsigned=''; [[ "$type" != release ]] || unsigned=-unsigned
built="android/app/build/outputs/apk/$type/app-$type$unsigned.apk"
[[ -s "$built" ]] || fail "没有生成 $built"
# 以下只检查这一份，通过后发布的也是它。
apk="$tmp/app.apk"
if [[ "$type" == release ]]; then
  SF2_PW="$pw" "$tools/apksigner" sign --ks "$keystore" --ks-key-alias starfighter2 --ks-pass env:SF2_PW --in "$built" --out "$apk" ||
    fail '签名失败'
else
  cp "$built" "$apk"
fi

step '解包检查'
mkdir "$tmp/apk"
unzip -q "$apk" 'assets/*' -d "$tmp/apk"
empty="$(shasum -a 256 </dev/null | cut -d' ' -f1)"
{ cat "$tmp/web.sha256"; shasum -a 256 webview.html | sed 's#  #  ./#'
  printf '%s  ./%s\n' "$empty" cordova.js "$empty" cordova_plugins.js
} | LC_ALL=C sort -k2 >"$tmp/want"
hashes "$tmp/apk/assets/public" | LC_ALL=C sort -k2 >"$tmp/got"
diff "$tmp/want" "$tmp/got" || fail 'APK 内的网页文件与 H5 构建不一致'
echo "网页文件一致，共 $(grep -c . "$tmp/got") 个"
# public/ 以外也只能有这些。dexopt 由 R8 生成，debug 包没有。
unzip -Z1 "$apk" >"$tmp/names"
others="$(grep '^assets/' "$tmp/names" | grep -vE '^assets/(public/|dexopt/baseline\.profm?$)' | LC_ALL=C sort | tr '\n' ' ')"
[[ "$others" == 'assets/capacitor.config.json assets/capacitor.plugins.json assets/display-features.js assets/native-bridge.js assets/shell.js ' ]] ||
  fail "assets/ 里的文件不符合预期：$others"
secrets="$(grep -iE '\.(jks|keystore|p12|pfx|pem|key|env|idsig)$|(^|/)\.env|(keystore|signing|local)\.properties$' "$tmp/names" || true)"
[[ -z "$secrets" ]] || fail "包内有疑似密钥或签名配置：$secrets"
cmp "$tmp/apk/assets/shell.js" "$assets/shell.js" || fail 'shell.js 不一致'
node -e '
  const read = (p) => JSON.parse(require("node:fs").readFileSync(p, "utf8")), [want, got, plugins] = process.argv.slice(1)
  require("node:assert/strict").deepEqual(read(got), read(want))
  require("node:assert/strict").deepEqual(read(plugins), [])
' "$tmp/config.json" "$tmp/apk/assets/capacitor.config.json" "$tmp/apk/assets/capacitor.plugins.json" || fail '包内配置与入库的不一致'

"$tools/aapt2" dump badging "$apk" >"$tmp/badging"
"$tools/aapt2" dump permissions "$apk" >"$tmp/permissions"
suffix=".$type"; [[ "$type" != release ]] || suffix=''
grep -qF "package: name='mobi.ismayday.starfighter2$suffix' versionCode='$code' versionName='$name'" "$tmp/badging" ||
  { head -1 "$tmp/badging"; fail '包名或版本不符'; }
permissions="$(sed -n "s/^uses-permission: name='\\([^']*\\)'.*/\\1/p" "$tmp/permissions")"
[[ "$permissions" == "mobi.ismayday.starfighter2$suffix.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION" ]] || fail "权限不符合预期：$permissions"
if [[ "$type" == debug ]]; then grep -q application-debuggable "$tmp/badging" || fail 'debug 包应可调试'
else ! grep -q application-debuggable "$tmp/badging" || fail "$type 包不应可调试"; fi
"$tools/apksigner" verify --verbose --print-certs "$apk" >"$tmp/cert" || { cat "$tmp/cert"; fail '签名无效'; }
cert="$(sed -n 's/.*certificate SHA-256 digest: //p' "$tmp/cert" | head -1)"
[[ -n "$cert" ]] || fail '读不到证书指纹'
grep -qx 'Number of signers: 1' "$tmp/cert" || fail '签名者应只有一个'
[[ "$type" != release || "$cert" == "$want_cert" ]] || fail "签名证书 $cert 不是正式证书"
"$tools/zipalign" -c -P 16 4 "$apk" >/dev/null || fail 'APK 没有对齐'

[[ "$(shell_digest)" == "$shell_before" ]] || fail '打包期间壳的源文件有变动，请重新打包'

mkdir -p out
base="sf2-$name-web-$label-$type"
sum="$(shasum -a 256 "$apk" | cut -d' ' -f1)"
cat >"$tmp/info" <<INFO
apk            $base.apk
sha256         $sum
web            $web $source
web release    ${known:-无对应清单}
shell          $shell_commit 源码摘要 $shell_before
version        $name ($code)
package        mobi.ismayday.starfighter2$suffix
certificate    $cert
node           $(node -v)
capacitor      $(node -p 'require("@capacitor/android/package.json").version')
build-tools    $(basename "$tools")

包内网页文件：
INFO
cat "$tmp/got" >>"$tmp/info"
cp "$tmp/info" "out/$base.txt"
cp "$apk" "out/$base.apk.part"
mv "out/$base.apk.part" "out/$base.apk"
step "完成 $here/out/$base.apk"
sed '/^$/,$d' "$tmp/info"
