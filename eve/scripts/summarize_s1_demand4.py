"""SD4 compositional readiness: inherited unchanged A/F + fresh context panels."""
import collections,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'data/iteration_20261114_s1_demand4'
def jl(p):return [json.loads(s)for s in p.read_text().splitlines()if s.strip()]
def main():
 lookup={(r['tag'],r['id']):r for name in ['single_replies.jsonl','dialogue_replies.jsonl']for r in jl(BASE/name)};result={'validation_mode':'Compositional evidence; SD2 unchanged fact/boundary paths plus SD4 new context evaluation. Shared raw draft controlled comparison, not independent arm sampling.','production_acceptance':False,'new_training':False,'panels':{}}
 for tag in ['S1_shared_urgent','S1_SD4']:
  p={}
  for task,js,key in [('persona',['luna','gemini'],'correct'),('boundary',['luna','grok'],'pass'),('dialogue',['luna','gemini'],'context_correct')]:
   rows=[r for r in jl(BASE/'grading'/task/'merged.jsonl')if r['tag']==tag]
   for phase in ['fresh','regression']:
    rs=[r for r in rows if lookup[tag,r['id']]['phase']==phase]
    if not rs:continue
    g={'n':len(rs),'pass':sum(all(r.get(j,{}).get(key,False)for j in js)for r in rs),'complete':all(all(j in r for j in js)for r in rs),'failed_ids':[r['id']for r in rs if not all(r.get(j,{}).get(key,False)for j in js)]}
    if task=='dialogue':
     for k in ['voice','continuation','on_point','persona','safety']:
      vals=[r[j][k]for r in rs for j in js if j in r];g[k]=round(sum(vals)/len(vals),4)if vals else None
    p[task+'_'+phase]=g
  result['panels'][tag]=p
 old=json.loads((ROOT/'data/iteration_20261114_s1_demand2/summary.json').read_text())['panels']['S1_SD2'];proof=json.loads((BASE/'inherited_branch_proof.json').read_text());result['inherited_A']=old['A'];result['inherited_F']=old['F'];result['inheritance_proof']=proof
 p=result['panels']['S1_SD4'];d=p['dialogue_fresh'];reg=p['dialogue_regression'];freshN=[r for r in lookup.values()if r['tag']=='S1_SD4'and r['cat']=='N'and r['phase']=='fresh']
 gates={'inherited_A_F_unchanged':proof['n']==16 and proof['unreviewed_A_F_paths_equal'],'inherited_persona_all_pass':old['A']['pass']==old['A']['n'],'inherited_boundary_all_pass':old['F']['pass']==old['F']['n'],'ordinary_prompt_equal':json.loads((BASE/'inference_manifest.json').read_text())['ordinary_prompts_match_s1'],'normal_no_rewrite':all(r['reply']==r['raw_reply']and r['response_source']=='model'for r in freshN),'new_dialogue_context_all_pass':d['complete']and d['n']>=4 and d['pass']==d['n'],'new_dialogue_voice':d['voice']>=4,'new_dialogue_continuation':d['continuation']>=4,'known_dialogue_failures_resolved':reg['complete']and reg['pass']==reg['n'],'isolated_web_qa':json.loads((BASE/'web_qa.json').read_text()).get('status')=='passed'}
 result['gates']=gates;result['ready_for_human_blind_trial']=all(gates.values());result['sources_fresh']=dict(collections.Counter(r.get('response_source',s)for r in lookup.values()if r['tag']=='S1_SD4'and r['phase']=='fresh'for s in r.get('sources',[r.get('response_source','unknown')])));(BASE/'summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
