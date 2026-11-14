"""Isolate independently authored repair training data before external/human review."""
import collections,hashlib,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));from m2_filter import embed,rule_check
B=ROOT/'data/review_rounds/s1-repair-20261114'
def jl(p):return [json.loads(x)for x in p.read_text().splitlines()if x.strip()]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 assert not (B/'isolated_candidates.jsonl').exists(),'Frozen isolated candidates already exist'
 rows=jl(B/'authored_candidates.jsonl');files=[ROOT/'data/eval/eval_v1.jsonl',ROOT/'data/iteration_20261113_natural/holdout.jsonl',ROOT/'data/iteration_20261113_persona_boundary/sealed_holdout.jsonl'];users=[]
 for folder in sorted((ROOT/'data').glob('iteration_*')):
  for name in ['fresh_single.jsonl','fresh_dialogues.jsonl','supplement_dialogues.jsonl','supplement_controls.jsonl']:
   f=folder/name
   if f.exists():files.append(f)
 for f in files:
  for r in jl(f):users.extend([r['user']]if'user'in r else r.get('users',[]));users.extend(h['content']for h in r.get('history',[])if h['role']=='user')
 consumed=ROOT/'data/iteration_20261114_context_train/consumed_eval_users.json';users.extend(json.loads(consumed.read_text())['users']);files.append(consumed);protected=list(dict.fromkeys(users))
 prior=ROOT/'data/review_rounds/s1-context-20261114/queue.jsonl';priorusers=list(dict.fromkeys(t['text']for r in jl(prior)for t in r['turns']if t['role']=='user'))
 pairs=[(r['id'],t['text'])for r in rows for t in r['turns']if t['role']=='user'];alltexts=protected+priorusers+[t for _,t in pairs];v=embed(alltexts);np=len(protected);nr=len(priorusers);sv=v[np+nr:];scores,ix=(sv@v[:np].T).max(dim=1);prev=(sv@v[np:np+nr].T).max(dim=1).values
 hits=[{'id':rid,'candidate_user':txt,'similarity':float(s),'protected_user':protected[int(j)]}for(rid,txt),s,j in zip(pairs,scores,ix)if s>.85];dups=[{'id':rid,'similarity':float(s)}for(rid,_),s in zip(pairs,prev)if s>.95];rules={r['id']:rule_check(r)for r in rows if rule_check(r)};excluded={x['id']for x in hits+dups}|set(rules);kept=[r for r in rows if r['id']not in excluded]
 assert len(kept)>=12,'Insufficient isolated new samples';(B/'isolated_candidates.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n'for r in kept));report={'threshold':.85,'prior_review_duplicate_threshold':.95,'all_user_turns_checked':len(pairs),'protected_unique_users':np,'candidate_dialogues':len(rows),'isolated_dialogues':len(kept),'isolated_assistant_turns':sum(len(r['turns'])//2 for r in kept),'focus_counts':dict(collections.Counter(r['focus']for r in kept)),'excluded_ids':sorted(excluded),'eval_near_hits':hits,'prior_review_near_duplicates':dups,'rule_failures':rules,'source_files_sha256':{str(f.relative_to(ROOT)):sha(f)for f in files+[prior]},'authored_sha256':sha(B/'authored_candidates.jsonl'),'isolated_sha256':sha(B/'isolated_candidates.jsonl'),'real_chat_DB_reads':False,'training_performed':False};(B/'isolation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(json.dumps({k:v for k,v in report.items()if k not in['source_files_sha256','eval_near_hits']},ensure_ascii=False))
if __name__=='__main__':main()
