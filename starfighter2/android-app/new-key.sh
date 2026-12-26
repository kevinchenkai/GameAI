#!/usr/bin/env bash
# ./new-key.sh
# 生成正式签名密钥，只需运行一次。请在自己的终端运行，密码只存进 macOS 钥匙串。
# 已有密钥、指纹或钥匙串条目时直接退出，不会覆盖。
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
fail() { printf '已停止：%s\n' "$*" >&2; exit 1; }

alias=starfighter2 service=starfighter2-android-key
keystore="${SF2_KEYSTORE:-$HOME/Keys/starfighter2-android/release.p12}"
keytool="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}/bin/keytool"

[[ -t 0 ]] || fail '请在自己的终端里直接运行，不要通过其他程序调用'
[[ -x "$keytool" ]] || fail "找不到 keytool：$keytool"
[[ "$keystore" == /* ]] || fail 'SF2_KEYSTORE 要写完整路径'
[[ ! -e "$keystore" ]] || fail "密钥已存在：$keystore"
[[ ! -e signing.sha256 ]] || fail 'signing.sha256 已存在，说明正式密钥已经定了'
! security find-generic-password -a "$alias" -s "$service" >/dev/null 2>&1 || fail "钥匙串里已有 $service"

dir="$(dirname "$keystore")"
mkdir -p "$dir"
! git -C "$dir" rev-parse --git-dir >/dev/null 2>&1 || fail "密钥不能放在 Git 仓库里：$dir"

echo '设置密钥密码：至少 12 位，只用英文字母、数字和半角符号。输入时不显示。'
IFS= read -rsp '密码：' pw; echo
IFS= read -rsp '再输一次：' again; echo
[[ "$pw" == "$again" ]] || fail '两次输入不一致'
[[ ${#pw} -ge 12 ]] || fail '密码不足 12 位'
! LC_ALL=C grep -q '[^ -~]' <<<"$pw" || fail '密码含有中文、全角或特殊字符'

umask 077
chmod 700 "$dir"
tmp="$(mktemp -d "$dir/.new.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

# 证书会随 APK 公开，名称里不放个人信息。
SF2_PW="$pw" "$keytool" -genkeypair -keystore "$tmp/key" -storetype PKCS12 -storepass:env SF2_PW \
  -alias "$alias" -keyalg RSA -keysize 4096 -sigalg SHA256withRSA -validity 10950 -dname 'CN=Star Fighter 2'
SF2_PW="$pw" "$keytool" -exportcert -keystore "$tmp/key" -storepass:env SF2_PW -alias "$alias" -file "$tmp/cert" 2>/dev/null
cert="$(shasum -a 256 "$tmp/cert" | cut -c1-64)"

# -T "" 表示不预先信任任何程序，每次读取都会弹窗。密码经标准输入传递，不出现在进程参数里。
printf 'add-generic-password -a %s -s %s -l "Star Fighter 2 Android 签名密码" -T "" -X %s\n' \
  "$alias" "$service" "$(printf %s "$pw" | xxd -p | tr -d '\n')" | security -i
security find-generic-password -a "$alias" -s "$service" >/dev/null 2>&1 || fail '写入钥匙串失败，没有留下密钥'
mv -n "$tmp/key" "$keystore"
[[ -s "$keystore" && ! -e "$tmp/key" ]] || fail "没能保存到 $keystore。请先在“钥匙串访问”里删除 $service，再重新运行"
(umask 022; echo "$cert" >signing.sha256)

cat <<DONE

完成。
  密钥      $keystore
  证书指纹  $cert（公开信息，已写入 signing.sha256）

请现在做两件事，丢了任何一样，以后都无法给朋友覆盖升级：
  1. 把密钥文件复制一份到这台 Mac 以外的地方。
  2. 把密码记进密码管理器，不要和密钥文件放在一起。
DONE
