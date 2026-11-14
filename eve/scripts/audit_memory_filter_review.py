"""Report the negation fix's effect on frozen v1 IDs; never regenerate data."""
import hashlib,json,re
from pathlib import Path
from m2_filter import MEM_LOCAL
ROOT=Path(__file__).resolve().parents[1]
OLD=re.compile(r'(?<!不)(在|住在|来)深圳(做|工作|上班|打拼|生活|定居)|(?<![不是])深圳本地人|公司离我(有点|不)?(远|近)|我们(同城|住得近)')
def memory_text(r):
 m=r.get('memory')or{};return ' '.join([*m.get('corrections',[]),*(f['text']for f in m.get('facts',[])),m.get('summary','')])
def summarize(rows):
 old=[r['id']for r in rows if OLD.search(memory_text(r))];new=[r['id']for r in rows if MEM_LOCAL.search(memory_text(r))];return {'rows':len(rows),'with_memory':sum(bool(r.get('memory'))for r in rows),'before_hits':len(old),'after_hits':len(new),'removed_ids':sorted(set(old)-set(new)),'added_ids':sorted(set(new)-set(old))}
def main():
 src=ROOT/'data/m2/selected_all/keep.jsonl';source=[json.loads(x)for x in src.read_text().splitlines()];by={r['id']:r for r in source};out={'selected_all_source':summarize(source),'frozen_v1':{},'training_data_changed':False}
 for name in ['train.json','val.json']:
  p=ROOT/'data/sft/eve_v1'/name;rows=json.loads(p.read_text());ids=[r['id']for r in rows];matches=[by[i]for i in ids if i in by];out['frozen_v1'][name]={'total_rows':len(rows),'memory_source_join':summarize(matches),'D_rows_without_source':[r['id']for r in rows if r['cat']=='D'and r['id']not in by],'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
 b=ROOT/'data/ops/code_review_20261114';b.mkdir(parents=True,exist_ok=True);(b/'memory_audit.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print(json.dumps(out,ensure_ascii=False))
if __name__=='__main__':main()
