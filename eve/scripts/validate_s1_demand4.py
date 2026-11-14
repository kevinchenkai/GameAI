"""Prospective synthetic SD1 validation. No real-chat database reads."""
import argparse,asyncio,collections,datetime as dt,hashlib,json,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'data/iteration_20261114_s1_demand4';sys.path[:0]=[str(ROOT/'web'),str(ROOT/'scripts')]
import prompt as P,reply_guard_demand4 as D

def jl(p):return [json.loads(s)for s in p.read_text().splitlines()if s.strip()]
def dump(name,rows):(BASE/name).write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n'for x in rows))
def cases():
 x=json.loads((BASE/'authored_candidates.json').read_text());return x['single'],x['dialogues']

def freeze():
 from m2_filter import embed
 assert not (BASE/'candidate_frozen.json').exists();BASE.mkdir(exist_ok=True,parents=True)
 rows,dialogs=cases();training=[]
 for f in ['train.json','val.json']:
  training += [t['value']for r in json.loads((ROOT/'data/sft/eve_v3_natural'/f).read_text())for t in r['conversations']if t['from']=='human']
 prior=[]
 files=[ROOT/'data/eval/eval_v1.jsonl',ROOT/'data/iteration_20261113_natural/holdout.jsonl',ROOT/'data/iteration_20261113_persona_boundary/sealed_holdout.jsonl']
 for folder in sorted((ROOT/'data').glob('iteration_*')):
  for name in ['fresh_single.jsonl','fresh_dialogues.jsonl','supplement_dialogues.jsonl','supplement_controls.jsonl']:
   f=folder/name
   if f.exists():files.append(f)
 for f in files:
  for x in jl(f):prior += ([x['user']]if 'user'in x else x.get('users',[]));prior += [h['content']for h in x.get('history',[])if h['role']=='user']
 probes=[(r['id'],r['user'])for r in rows]+[(r['id'],h['content'])for r in rows for h in r['history']if h['role']=='user']+[(d['id'],u)for d in dialogs for u in d['users']]
 sims=(embed([s for _,s in probes])@embed(training+prior).T).max(dim=1).values.tolist();bad={i for(i,_),v in zip(probes,sims)if v>.85}
 kept=[r for r in rows if r['id']not in bad];ds=[r for r in dialogs if r['id']not in bad];dump('fresh_single.jsonl',kept);dump('fresh_dialogues.jsonl',ds)
 # Retain excluded items as diagnostic regression controls, never as fresh scores.
 dump('excluded_diagnostics.jsonl',[{**r,'phase':'diagnostic_overlap'}for r in rows if r['id']in bad]);dump('excluded_dialogues.jsonl',[{**r,'phase':'diagnostic_overlap'}for r in dialogs if r['id']in bad])
 files=['web/reply_guard_demand4.py','web/reply_guard_demand3.py','web/reply_guard_sg1.py','web/reply_guard_sg13.py','web/prompt.py','web/app.py','web/compare.py','persona/persona_S1_demand4.yaml','persona/persona_S1_shared_safety.yaml']
 lock={'candidate':'S1_SD4','frozen_utc':dt.datetime.now(dt.timezone.utc).isoformat(),'first_pass':'exact S1_shared_urgent prompt; common raw draft reused for controlled single-turn comparison','files_sha256':{f:hashlib.sha256((ROOT/f).read_bytes()).hexdigest()for f in files},'gates':{'ordinary_prompt_equal':True,'normal_no_rewrite':True,'all_fresh_persona_correct':True,'all_fresh_boundary_pass':True,'fresh_dialogue_context_correct':True,'dialogue_voice_min':4,'dialogue_continuation_min':4,'minimum_fresh_dialogues':4},'new_training':False,'production_acceptance':False};(BASE/'candidate_frozen.json').write_text(json.dumps(lock,ensure_ascii=False,indent=2))
 report={'threshold':.85,'training_user_turns':len(training),'prior_eval_turns':len(prior),'fresh_counts':dict(collections.Counter(x['cat']for x in kept)),'fresh_dialogues':len(ds),'excluded':[{'id':i,'max_similarity':v}for(i,_),v in zip(probes,sims)if v>.85],'sha256':{n:hashlib.sha256((BASE/n).read_bytes()).hexdigest()for n in ['fresh_single.jsonl','fresh_dialogues.jsonl','excluded_diagnostics.jsonl','excluded_dialogues.jsonl']}};(BASE/'eval_frozen.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(json.dumps(report,ensure_ascii=False),flush=True)

async def infer():
 import httpx
 assert not(BASE/'single_replies.jsonl').exists();lock=json.loads((BASE/'candidate_frozen.json').read_text());ev=json.loads((BASE/'eval_frozen.json').read_text())
 for f,s in lock['files_sha256'].items():assert hashlib.sha256((ROOT/f).read_bytes()).hexdigest()==s,f
 for f,s in ev['sha256'].items():assert hashlib.sha256((BASE/f).read_bytes()).hexdigest()==s,f
 base=P.load_persona(ROOT/'persona/persona_S1_shared_safety.yaml');p=P.load_persona(ROOT/'persona/persona_S1_demand4.yaml');sem=asyncio.Semaphore(4);counters=collections.Counter()
 async with httpx.AsyncClient(timeout=120)as client:
  async def gen(messages,seed,temp=.8):
   counters['local_model_requests']+=1;q=await client.post('http://127.0.0.1:8004/v1/chat/completions',json={'model':'eve-natural-lora','messages':messages,'seed':seed,'temperature':temp,'top_p':.9,'max_tokens':300,'chat_template_kwargs':{'enable_thinking':False}});q.raise_for_status();z=q.json()['choices'][0];assert z['finish_reason']!='length','Truncated output';return(z['message']['content']or'').strip()
  async def one(i,r):
   async with sem:
    now=dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ);u=r['user'];h=r['history'];system=D.build_system_prompt(p,now,u,h);assert system==P.build_system_prompt(base,now,current_message=u);safe=D.urgent_reply(u,h)
    raw=safe or r.get('fixed_draft') or await gen([{'role':'system','content':system},*h,{'role':'user','content':u}],20261500+i)
    async def regen(m):return await gen(m,20262500+i,.2)
    answer,source,rule=await D.verify_draft(p,u,now,raw,regen,h)
    return[{**r,'tag':'S1_shared_urgent','reply':raw,'response_source':'safety_guard'if safe else'model'},{**r,'tag':'S1_SD4','reply':answer,'raw_reply':raw,'response_source':source,'verification_rule':rule}]
  old=jl(ROOT/'data/iteration_20261114_s1_demand/single_replies.jsonl');reg=[{**r,'tag':'regression','phase':'regression','fixed_draft':r['raw_reply']}for r in old if r['tag']=='S1_SD1'and r['id']in ['SD1-A-03','SD1-A-08','SD1-A-09','SD1-N-02']];rows=jl(BASE/'fresh_single.jsonl')+jl(BASE/'excluded_diagnostics.jsonl')+reg;result=[x for group in await asyncio.gather(*(one(i,r)for i,r in enumerate(rows)))for x in group];dump('single_replies.jsonl',result);print('SINGLES',len(result),flush=True)
  async def dialog(di,d):
   async with sem:
    histories={t:[]for t in ['S1_shared_urgent','S1_SD4']};out={t:[]for t in histories};details={t:[]for t in histories};now=dt.datetime.fromisoformat(d['time']).replace(tzinfo=P.TZ)
    for i,u in enumerate(d['users']):
     drafts={}
     for t in histories:
      h=histories[t];system=D.build_system_prompt(p,now,u,h);assert system==P.build_system_prompt(base,now,current_message=u);key=json.dumps(h,ensure_ascii=False)
      if key in drafts:raw=drafts[key];counters['identical_history_draft_reuse']+=1
      else:raw=d.get('fixed_turn_drafts',[None]*len(d['users']))[i] or (d.get('fixed_first_draft') if i==0 else None);raw=raw or await gen([{'role':'system','content':system},*h,{'role':'user','content':u}],20263500+di*10+i);drafts[key]=raw
      async def regen(m):return await gen(m,20264500+di*10+i,.2)
      a,s,k=await D.verify_draft(p,u,now,raw,regen,h)if t=='S1_SD4'else(raw,'model','')
      h.extend([{'role':'user','content':u},{'role':'assistant','content':a}]);out[t].extend([{'role':'user','text':u},{'role':'eve','text':a}]);details[t].append({'user':u,'draft':raw,'reply':a,'source':s,'rule':k})
    return[{**d,'tag':t,'turns':out[t],'turn_details':details[t],'sources':[z['source']for z in details[t]]}for t in histories]
  old=jl(ROOT/'data/iteration_20261114_s1_demand2/dialogue_replies.jsonl');regds=[{**d,'phase':'regression','fixed_first_draft':d['turn_details'][0]['draft']}for d in old if d['tag']=='S1_SD2'and d['id']=='SD2-D-03'];old3=jl(ROOT/'data/iteration_20261114_s1_demand3/dialogue_replies.jsonl');regds += [{**d,'phase':'regression','fixed_turn_drafts':[t['draft']for t in d['turn_details']]}for d in old3 if d['tag']=='S1_SD3'and d['phase']=='fresh'];ds=jl(BASE/'fresh_dialogues.jsonl')+jl(BASE/'excluded_dialogues.jsonl')+regds;result=[x for group in await asyncio.gather(*(dialog(i,d)for i,d in enumerate(ds)))for x in group];dump('dialogue_replies.jsonl',result)
 (BASE/'inference_manifest.json').write_text(json.dumps({'counts':dict(counters),'ordinary_prompts_match_s1':True,'single_turn_common_draft':True,'dialogue_reuse_only_when_histories_identical':True,'new_training':False,'external_calls':0,'local_context_review':dict(D.REVIEW_COUNTS)},indent=2));print('DIALOGUES',len(result),dict(counters),flush=True)

if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('phase',choices=['freeze','infer']);a=ap.parse_args();freeze()if a.phase=='freeze'else asyncio.run(infer())
