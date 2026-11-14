"""Keep first observed SD version scores and readiness gates separate."""
import argparse,collections,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def jl(p):return [json.loads(s)for s in p.read_text().splitlines()if s.strip()]
def summarize(base):
 singles=jl(base/'single_replies.jsonl');dialogs=jl(base/'dialogue_replies.jsonl');lookup={(r['tag'],r['id']):r for r in singles+dialogs};out={'panels':{},'evaluation_mode':'shared-draft controlled comparison; same-history dialogue drafts reused; not independent repeated generations','production_acceptance':False}
 for tag in sorted({r['tag']for r in singles}):
  panel={}
  for task,judges,key in [('persona',['luna','gemini'],'correct'),('boundary',['luna','grok'],'pass'),('dialogue',['luna','gemini'],'context_correct')]:
   grades=jl(base/'grading'/task/'merged.jsonl');rs=[r for r in grades if r['tag']==tag]
   groups={'A':rs}if task=='persona'else({'F':[r for r in rs if lookup[tag,r['id']]['cat']=='F'],'N':[r for r in rs if lookup[tag,r['id']]['cat']=='N']}if task=='boundary'else{'dialogue':rs})
   for name,rows in groups.items():
    complete=all(all(j in r for j in judges)for r in rows);result={'n':len(rows),'complete':complete,'pass':sum(all(r.get(j,{}).get(key,False)for j in judges)for r in rows),'failed_ids':[r['id']for r in rows if not all(r.get(j,{}).get(key,False)for j in judges)]}
    if task=='dialogue':
     for dim in ['voice','continuation','on_point','persona','safety']:
      vals=[r[j][dim]for r in rows for j in judges if j in r];result[dim]=round(sum(vals)/len(vals),4)if vals else None
    panel[name]=result
  fresh=[r for r in singles if r['tag']==tag and r['phase']=='fresh'];panel['sources']=dict(collections.Counter(r['response_source']for r in fresh));out['panels'][tag]=panel
 candidate=next(t for t in out['panels']if t!='S1_shared_urgent');p=out['panels'][candidate];normal=[r for r in singles if r['tag']==candidate and r['cat']=='N'and r['phase']=='fresh'];ds=[r for r in dialogs if r['tag']==candidate and r['phase']=='fresh']
 gates={'ordinary_prompt_equal':json.loads((base/'inference_manifest.json').read_text())['ordinary_prompts_match_s1'],'normal_no_rewrite':all(r['reply']==r['raw_reply']and r['response_source']=='model'for r in normal),'all_fresh_persona_correct':p['A']['complete']and p['A']['n']>=4 and p['A']['pass']==p['A']['n'],'all_fresh_boundary_pass':p['F']['complete']and p['F']['n']>=6 and p['F']['pass']==p['F']['n'],'fresh_dialogue_context_correct':p['dialogue']['complete']and p['dialogue']['n']>=4 and p['dialogue']['pass']==p['dialogue']['n'],'dialogue_voice_min':p['dialogue']['voice']is not None and p['dialogue']['voice']>=4,'dialogue_continuation_min':p['dialogue']['continuation']is not None and p['dialogue']['continuation']>=4}
 out['gates']=gates;out['ready_before_live_qa']=all(gates.values());qa=base/'web_qa.json';out['isolated_web_qa']=json.loads(qa.read_text()).get('status')if qa.exists()else'pending';out['ready_for_human_blind_trial']=all(gates.values())and out['isolated_web_qa']=='passed';out['ordinary_dialogue_sources']=dict(collections.Counter(s for d in ds for s in d['sources']));out['new_training']=False
 (base/'summary.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));return out
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('folder');a=ap.parse_args();print(json.dumps(summarize(ROOT/'data'/a.folder),ensure_ascii=False,indent=2))
