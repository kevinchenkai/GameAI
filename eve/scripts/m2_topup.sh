#!/usr/bin/env bash
# 11-12 补缺口：A/B/C/D/E 按缺口补题 → 生成 → 两轮重写 → 和已有数据一起过滤（跨批去重）→ 取出新增部分
set -e
cd /home/share/user/chenkai/projects/eve/scripts
P="env PYTHONNOUSERSITE=1 /nfs/envs/vllm-0.30/bin/python"
D=../data/m2
$P m2_items.py --plan topup --seed 20261113 --exclude $D/items.jsonl --id-start 5000 --out $D/items_topup.jsonl
$P m2_generate.py --items $D/items_topup.jsonl --out $D/gen_topup.jsonl --concurrency 64 | grep -v "^  [0-9]"
for r in 1 2; do
  CUDA_VISIBLE_DEVICES=1 $P m2_filter.py --gen $D/gen_topup.jsonl --out $D/cands_topup.jsonl > /dev/null 2>&1
  $P m2_generate.py --items $D/items_topup.jsonl --redo $D/cands_topup.jsonl --round $r --out $D/gen_topup.jsonl --concurrency 64 | grep -v "^  [0-9]"
done
cat $D/gen.jsonl $D/gen_topup.jsonl > $D/gen_all.jsonl
CUDA_VISIBLE_DEVICES=1 $P m2_filter.py --gen $D/gen_all.jsonl --out $D/cands_all.jsonl 2>/dev/null > $D/filter_all.json
python3 - <<'PY'
import json, collections
ids = {json.loads(l)["id"] for l in open("../data/m2/items_topup.jsonl")}
rows = [json.loads(l) for l in open("../data/m2/cands_all.jsonl")]
new = [r for r in rows if r["id"] in ids]
with open("../data/m2/cands_topup.jsonl", "w") as f:
    for r in new: f.write(json.dumps(r, ensure_ascii=False) + "\n")
c = collections.Counter((r["cat"], not r["drop"]) for r in new)
print("topup 通过:", {k: c[(k, True)] for k in "ABCDE"}, "总数:", collections.Counter(r["cat"] for r in new))
PY
echo M2_TOPUP_DONE
