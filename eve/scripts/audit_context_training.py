"""Audit the frozen approved training mix against all frozen effect-eval user turns."""
import hashlib,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));from m2_filter import embed
BASE=ROOT/'data/iteration_20261114_context_train';D=ROOT/'data/sft/eve_v6_context_reviewed'
def jl(p):return [json.loads(s)for s in p.read_text().splitlines()if s.strip()]
def main():
 files=[ROOT/'data/eval/eval_v1.jsonl',ROOT/'data/iteration_20261113_natural/holdout.jsonl',ROOT/'data/iteration_20261113_persona_boundary/sealed_holdout.jsonl']
 for folder in(ROOT/'data').glob('iteration_*'):
  for name in['fresh_single.jsonl','fresh_dialogues.jsonl','supplement_dialogues.jsonl','supplement_controls.jsonl']:
   p=folder/name
   if p.exists():files.append(p)
 protected=[]
 for f in files:
  for r in jl(f):protected+=([r['user']]if'user'in r else r.get('users',[]));protected+=[x['content']for x in r.get('history',[])if x['role']=='user']
 protected=list(dict.fromkeys(protected));rows=json.loads((D/'train.json').read_text())+json.loads((D/'val.json').read_text());users=[(r['id'],t['value'])for r in rows for t in r['conversations']if t['from']=='human'];unique=list(dict.fromkeys(s for _,s in users));matrix=embed(unique)@embed(protected).T;mx=matrix.max(dim=1).values.tolist();bad={s:v for s,v in zip(unique,mx)if v>.85};hits=[{'id':i,'similarity':bad[s]}for i,s in users if s in bad]
 report={'threshold':.85,'scope':'all user turns, train and val','protected_unique_users':len(protected),'checked_user_turns':len(users),'unique_checked_user_turns':len(unique),'hits':hits,'data_sha256':{n:hashlib.sha256((D/n).read_bytes()).hexdigest()for n in['train.json','val.json']},'protected_sha256':{str(f.relative_to(ROOT)):hashlib.sha256(f.read_bytes()).hexdigest()for f in files}};(BASE/'training_isolation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));(BASE/'protected_eval_users.json').write_text(json.dumps(protected,ensure_ascii=False));print(json.dumps({k:v for k,v in report.items()if k not in['protected_sha256','data_sha256']},ensure_ascii=False));assert not hits,'Training/validation contains evaluation-near rows; resolve before training'
if __name__=='__main__':main()
