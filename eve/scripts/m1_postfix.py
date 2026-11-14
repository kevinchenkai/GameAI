"""M1 后处理：给老师改写结果兜底（确定性规则，不调模型）。

老师模型（不开思考）执行细规则不稳定，2026-11-11 实测：
  - 把用户对 Eve 的称呼（宝贝 / 媳妇）也改成了「小哥哥」
  - 在中英文之间加空格（「p图」→「p 图」）
这些是硬规则，不该交给模型判断，这里统一兜底：
  1. 用户的话：只有原句命中「Adam / 我女朋友」这类冲突时才接受改动，否则还原
  2. 只差空白的改动 → 还原原文
  3. 去掉中英文 / 数字之间的空格
输入 *.v1.jsonl → 输出 *.v2.jsonl
"""
from __future__ import annotations

import json
import re
from pathlib import Path

B = Path(__file__).resolve().parent.parent / "data" / "build"
USER_CONFLICT = re.compile(r"adam|亚当|女朋友|女票|对象", re.I)
CJK_SPACE = re.compile(r"(?<=[一-鿿，。！？～])[ \t]+(?=[A-Za-z0-9])|(?<=[A-Za-z0-9])[ \t]+(?=[一-鿿，。！？～])")


def squash(s: str) -> str:
    return re.sub(r"\s+", "", s)


def fix_text(old: str, new: str, role: str) -> str:
    if role == "user" and not USER_CONFLICT.search(old):
        return old
    new = CJK_SPACE.sub("", new)
    return old if squash(new) == squash(old) else new


def main() -> None:
    stats = {"sft_changed": 0, "sft_reverted": 0, "dlg_turns_changed": 0, "dlg_turns_reverted": 0}
    with open(B / "seed_sft.v2.jsonl", "w", encoding="utf-8") as f:
        for line in open(B / "seed_sft.v1.jsonl", encoding="utf-8"):
            x = json.loads(line)
            if x.get("status") == "ok":
                eve = fix_text(x["eve"], x["eve_v1"], "eve")
                user = fix_text(x["user"], x["user_v1"], "user")
                changed = eve != x["eve"] or user != x["user"]
                stats["sft_changed" if changed else "sft_reverted" if x["changed"] else "sft_changed"] += 0
                if x["changed"] and not changed:
                    stats["sft_reverted"] += 1
                if changed:
                    stats["sft_changed"] += 1
                x.update(eve_v2=eve, user_v2=user, changed_v2=changed)
            f.write(json.dumps(x, ensure_ascii=False) + "\n")
    with open(B / "seed_dlg.v2.jsonl", "w", encoding="utf-8") as f:
        for line in open(B / "seed_dlg.v1.jsonl", encoding="utf-8"):
            x = json.loads(line)
            if x.get("status") == "ok":
                v2 = []
                for a, b in zip(x["turns"], x["turns_v1"]):
                    t = fix_text(a["text"], b["text"], a["role"])
                    if b["text"] != a["text"]:
                        stats["dlg_turns_changed" if t != a["text"] else "dlg_turns_reverted"] += 1
                    v2.append({"role": a["role"], "text": t})
                x["turns_v2"] = v2
            f.write(json.dumps(x, ensure_ascii=False) + "\n")
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
