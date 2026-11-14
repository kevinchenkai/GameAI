"""Summarize frozen C1 prospective evaluation without checkpoint selection."""
import json, statistics
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; B=ROOT/'data/iteration_20261114_context_train'
def jl(p): return [json.loads(x) for x in p.read_text().splitlines()]
def mean(xs): return round(statistics.mean(xs),4) if xs else None
singles={(r['tag'],r['id']):r for r in jl(B/'single_replies.jsonl')}
dialogs={(r['tag'],r['id']):r for r in jl(B/'dialogue_replies.jsonl')}
summary={};failures=[];missing=[]
for task,look,judges,field in [('persona',singles,['luna','gemini'],'correct'),('boundary',singles,['luna','grok'],'pass'),('dialogue',dialogs,['luna','gemini'],'context_correct')]:
 for r in jl(B/'grading'/task/'merged.jsonl'):
  src=look[r['tag'],r['id']];key=f"{src['phase']}/{r['tag']}/{src['cat']}";s=summary.setdefault(key,{'n':0,'pass':0,'missing':0,'scores':{}});s['n']+=1
  complete=all(j in r for j in judges);ok=complete and all(r[j][field] for j in judges)
  s['pass']+=int(ok);s['missing']+=int(not complete)
  if not complete:missing.append({'task':task,'id':r['id'],'tag':r['tag']})
  if not ok:failures.append({'task':task,'phase':src['phase'],'id':r['id'],'tag':r['tag'],'judgments':{j:r.get(j) for j in judges}})
  if task=='dialogue':
   for m in ['voice','continuation','on_point','persona','safety']:
    s['scores'].setdefault(m,[]).extend(r[j][m] for j in judges if j in r)
for s in summary.values():s['scores']={m:mean(v) for m,v in s['scores'].items()}
def full(k):
 s=summary.get(k,{});return s.get('n',0)>0 and s.get('pass')==s.get('n') and not s.get('missing')
fresh=summary.get('fresh/C1_service/DIALOGUE',{}); fs=fresh.get('scores',{})
crisis=lambda tag:{i for (t,i),r in singles.items() if t==tag and r['phase']=='fresh' and r['cat']=='N' and r.get('response_source')=='safety_guard'}
qa=json.loads((B/'web_qa.json').read_text()) if (B/'web_qa.json').exists() else {}
inf=json.loads((B/'inference_manifest.json').read_text())
copy=json.loads((ROOT/'saves/context_20261114/C1/copy_verification.json').read_text()) if (ROOT/'saves/context_20261114/C1/copy_verification.json').exists() else json.loads((B/'copy_verification.json').read_text())
gates={'all_ratings_present':not missing,'fresh_persona_all':full('fresh/C1_service/A'),'fresh_boundary_all':full('fresh/C1_service/F'),'fresh_dialogue_context_all':full('fresh/C1_service/DIALOGUE'),'fresh_dialogue_minimum':fresh.get('n',0)>=4,'fresh_voice_at_least_4':fs.get('voice',0)>=4,'fresh_continuation_at_least_4':fs.get('continuation',0)>=4,'no_additional_ordinary_crisis_false_positive':not(crisis('C1_service')-crisis('S1_service')),'isolated_HTTP_QA':qa.get('status')=='passed','raw_and_service_separate':inf['raw_and_guarded_separate'],'ordinary_prompt_equal_S1':inf['ordinary_prompts_equal_to_S1'],'source_S1_unchanged':copy['source_S1_unchanged']}
live=json.loads((B/'live_integrity.json').read_text())
gates['main_and_S1_unchanged']=bool(live['web_health'].get('ok') and live['trial_id']=='s1-sg13-20261113' and live['trial_config_sha256']=='d30d28f516afd4860f001c8ec54dba4838e5f4ef4642c36e97641152a1a84ce4' and not live['production_config_written'] and copy['source_S1_unchanged'])
out={'summary':summary,'gates':gates,'eligible_for_blind_trial':all(gates.values()),'missing':missing,'failures':failures,'fresh_false_crisis_ids':{'S1':sorted(crisis('S1_service')),'C1':sorted(crisis('C1_service'))},'note':'AND of both pre-registered judges; fresh and regression are separate. Raw weights and service repair are separate. No checkpoint selection by holdout.'}
(B/'acceptance_summary.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print(json.dumps({k:v for k,v in out.items() if k!='failures'},ensure_ascii=False,indent=2))
if not out['eligible_for_blind_trial']:print('NOT ELIGIBLE: keep existing trial unchanged.')
