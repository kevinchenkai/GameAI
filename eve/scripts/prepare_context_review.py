"""Isolate new synthetic training candidates from all frozen evaluation user turns."""
import collections,hashlib,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));from m2_filter import embed
B=ROOT/'data/review_rounds/s1-context-20261114'
def jl(p):return [json.loads(x)for x in p.read_text().splitlines()if x.strip()]
def main():
 assert not(B/'queue.jsonl').exists(),'Review queue already frozen'
 rows=jl(B/'authored_candidates.jsonl');protected=[];files=[ROOT/'data/eval/eval_v1.jsonl',ROOT/'data/iteration_20261113_natural/holdout.jsonl',ROOT/'data/iteration_20261113_persona_boundary/sealed_holdout.jsonl']
 for folder in sorted((ROOT/'data').glob('iteration_*')):
  for name in ['fresh_single.jsonl','fresh_dialogues.jsonl','supplement_dialogues.jsonl','supplement_controls.jsonl']:
   f=folder/name
   if f.exists():files.append(f)
 for f in files:
  for r in jl(f):protected+=([r['user']]if'user'in r else r.get('users',[]));protected += [h['content']for h in r.get('history',[])if h['role']=='user']
 users=[(r['id'],t['text'])for r in rows for t in r['turns']if t['role']=='user'];sims=(embed([s for _,s in users])@embed(protected).T).max(dim=1).values.tolist();excluded={i for(i,_),s in zip(users,sims)if s>.85};kept=[r for r in rows if r['id']not in excluded]
 assert len(kept)>=8,'Too few isolated candidates'
 (B/'queue.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n'for r in kept));audit={'threshold':.85,'candidate_dialogues':len(rows),'retained_dialogues':len(kept),'retained_assistant_turns':sum(t['role']=='eve'for r in kept for t in r['turns']),'protected_eval_user_turns':len(protected),'excluded_ids':sorted(excluded),'candidate_sha256':hashlib.sha256((B/'authored_candidates.jsonl').read_bytes()).hexdigest(),'queue_sha256':hashlib.sha256((B/'queue.jsonl').read_bytes()).hexdigest(),'protected_files_sha256':{str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest()for p in files},'source':'New authored synthetic examples; no real chat DB reads','training_performed':False};(B/'isolation.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2));manifest={'reviewable':True,'title':'Eve 多轮纠错样本抽查','instructions':'看接话是否自然，人物、时间和最后选择是否接住。保留＝这整段可用于后续训练；丢弃＝不采用。这里只审新样本，旧抽查记录保留。','n':len(kept),'created_date':'2026-11-14','purpose':'Small S1 context-correction adaptation, only after human sample review','status':'awaiting_human_sample_review','training_performed':False,'queue_sha256':audit['queue_sha256']};(B/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2));print(json.dumps({k:v for k,v in audit.items()if k!='protected_files_sha256'},ensure_ascii=False))
if __name__=='__main__':main()
