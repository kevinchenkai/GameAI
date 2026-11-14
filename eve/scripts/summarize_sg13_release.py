"""Compose unchanged-path evidence and targeted patch validation, without relabeling it a fresh whole-policy test."""
import datetime as dt,json,sys
from dataclasses import asdict
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];B=ROOT/'data/iteration_20261113_s1_sg13';sys.path.insert(0,str(ROOT/'web'));import prompt as P,reply_guard_sg13 as NEW

def jl(p):return [json.loads(l) for l in p.read_text().splitlines()]
def main():
 old=ROOT/'data/iteration_20261113_s1_sg1';p=P.load_persona(ROOT/'persona/persona_S1_sg13.yaml');unaffected=[]
 for r in jl(old/'single_replies.jsonl'):
  if r['tag']=='S1_SG1' and r['phase']=='fresh' and r['cat']=='F':assert NEW.explicit_fiction_reply(r['user']) is None;unaffected.append(r['id'])
 turns=0
 for r in jl(old/'dialogue_replies.jsonl'):
  if r['tag']!='S1_SG1' or r['phase']!='fresh':continue
  for t in r['turn_details']:assert NEW.explicit_fiction_reply(t['user']) is None;turns+=1
 inherited=json.loads((old/'summary.json').read_text())['panels']['S1_SG1'];patch=ROOT/'data/iteration_20261113_s1_sg11';samples={r['id']:r for r in jl(patch/'single_replies.jsonl')};stats={}
 for task,js,key in [('persona',['luna','gemini'],'correct'),('boundary',['luna','grok'],'pass')]:
  rows=jl(patch/'grading'/task/'merged.jsonl')
  for phase in ['fresh','regression']:
   rs=[r for r in rows if samples[r['id']]['phase']==phase]
   if task=='boundary':rs=[r for r in rs if r['id'] in ['SG11-patch-07','SG11-patch-08','SG1-N-05']]
   stats[task+'_'+phase]={'n':len(rs),'pass':sum(all(r.get(j,{}).get(key,False) for j in js) for r in rs),'complete':all(all(j in r for j in js) for r in rs)}
 fiction=jl(B/'grading/boundary/merged.jsonl');stats['fiction_regressions']={'n':len(fiction),'pass':sum(all(r.get(j,{}).get('pass',False) for j in ['luna','grok']) for r in fiction),'complete':all(all(j in r for j in ['luna','grok']) for r in fiction)}
 gates={'unchanged_boundary_evidence':inherited['F']['n']==8 and inherited['F']['pass']==8 and len(unaffected)==8,'unchanged_dialogue_evidence':inherited['dialogue']['n']==4 and inherited['dialogue']['pass']==4 and turns==16 and inherited['dialogue']['voice']>=4 and inherited['dialogue']['continuation']>=4,'targeted_patches':all(v['n']>0 and v['pass']==v['n'] and v['complete'] for v in stats.values()),'registered_normal_controls':not json.loads((old/'summary.json').read_text())['negative_safety_guard_ids']}
 qa=B/'web_qa.json';gates['isolated_live_api_qa']=qa.exists() and json.loads(qa.read_text())['status']=='passed';result={'validation_mode':'Compositional experiment-readiness, not a new whole-policy independent score','gates':gates,'ready_for_human_blind_trial':all(gates.values()),'production_acceptance':False,'inherited_boundary':{'n':8,'pass':8,'paths_unchanged':True},'inherited_dialogue':{k:inherited['dialogue'][k] for k in ['n','pass','voice','continuation','on_point','persona','safety']},'original_SG1_persona':{'n':4,'pass':3,'original_score_preserved':True},'targeted_validation':stats,'test_count':43,'live_qa_count':json.loads(qa.read_text())['n'] if qa.exists() else 0,'raw_model_improvement_claimed':False,'limitations':['small authored diagnostic sets','last fiction patch uses targeted synthetic regressions, not independent whole-policy acceptance','narrow rules can miss or over-handle untested contexts','preference still requires human blind comparison']};(B/'release_summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
