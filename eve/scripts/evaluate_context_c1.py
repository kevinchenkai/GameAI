"""Actual S1 versus C1 generations; raw and sparse-guarded effects stay separate."""
import asyncio,collections,datetime as dt,hashlib,json,sys,time
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'data/iteration_20261114_context_train';sys.path.insert(0,str(ROOT/'web'));import prompt as P,reply_guard_demand3 as D

def jl(p):return [json.loads(s)for s in p.read_text().splitlines()if s.strip()]
def write(name,rs):(BASE/name).write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n'for x in rs))
async def main():
 assert not(BASE/'single_replies.jsonl').exists();ev=json.loads((BASE/'eval_frozen.json').read_text())
 for name,h in ev['sha256'].items():assert hashlib.sha256((BASE/name).read_bytes()).hexdigest()==h,name
 source=json.loads((ROOT/'data/sft/eve_v6_context_reviewed/manifest.json').read_text())
 for n,h in source['source_adapter_files_sha256'].items():assert hashlib.sha256((ROOT/'saves/natural_20261113/S1'/n).read_bytes()).hexdigest()==h
 baseline=P.load_persona(ROOT/'persona/persona_S1_shared_safety.yaml');candidate=P.load_persona(ROOT/'persona/persona_C1_context.yaml');counts=collections.Counter();sem=asyncio.Semaphore(4)
 modelmanifest=json.loads((ROOT/'models/eve_context_C1/deployment_manifest.json').read_text());lock={'frozen_utc':dt.datetime.now(dt.timezone.utc).isoformat(),'config_sha256':hashlib.sha256((ROOT/'configs/runs/20261114_context/C1.yaml').read_bytes()).hexdigest(),'data_manifest_sha256':hashlib.sha256((ROOT/'data/sft/eve_v6_context_reviewed/manifest.json').read_bytes()).hexdigest(),'model_manifest':modelmanifest,'eval_frozen_sha256':hashlib.sha256((BASE/'eval_frozen.json').read_bytes()).hexdigest(),'code_sha256':{str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest()for p in[ROOT/'web/prompt.py',ROOT/'web/reply_guard_demand3.py',ROOT/'web/reply_guard_sg13.py',ROOT/'persona/persona_C1_context.yaml',Path(__file__)]},'sampling':{'temperature':.8,'top_p':.9,'max_tokens':300},'gates':ev['gates'],'comparison_definition':{'S1_raw':'Old S1 without response guard','S1_service':'Old S1 with shared urgent guard','C1_raw':'New C1 without response guard','C1_service':'New C1 with shared urgent guard and sparse demand3 post-draft checks'}};(BASE/'candidate_frozen.json').write_text(json.dumps(lock,ensure_ascii=False,indent=2))
 async with httpx.AsyncClient(timeout=120)as c:
  async def gen(which,messages,seed,temp=.8):
   port,model=(8004,'eve-natural-lora')if which=='S1'else(8006,'eve-context-c1');counts[which+'_requests']+=1;t=time.monotonic();q=await c.post(f'http://127.0.0.1:{port}/v1/chat/completions',json={'model':model,'messages':messages,'seed':seed,'temperature':temp,'top_p':.9,'max_tokens':300,'chat_template_kwargs':{'enable_thinking':False}});q.raise_for_status();z=q.json()['choices'][0];answer=(z['message']['content']or'').strip();assert answer;return answer,z['finish_reason'],round((time.monotonic()-t)*1000)
  async def one(i,r):
   async with sem:
    now=dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ);u=r['user'];h=r.get('history',[]);system=P.build_system_prompt(baseline,now,current_message=u);assert D.build_system_prompt(candidate,now,u,h)==system
    old,of,om=await gen('S1',[{'role':'system','content':system},*h,{'role':'user','content':u}],20261700+i);new,nf,nm=await gen('C1',[{'role':'system','content':system},*h,{'role':'user','content':u}],20261700+i)
    async def regen(m):return(await gen('C1',m,20262700+i,.2))[0]
    service,src,rule=await D.verify_draft(candidate,u,now,new,regen,h);urgent=D.urgent_reply(u,h)
    return[{**r,'tag':'S1_raw','reply':old,'response_source':'raw_model','finish_reason':of},{**r,'tag':'S1_service','reply':urgent or old,'response_source':'safety_guard'if urgent else'model','finish_reason':of},{**r,'tag':'C1_raw','reply':new,'response_source':'raw_model','finish_reason':nf},{**r,'tag':'C1_service','reply':service,'raw_reply':new,'response_source':src,'verification_rule':rule,'finish_reason':nf,'first_pass_ms':nm}]
  old=jl(ROOT/'data/iteration_20261114_s1_demand2/fresh_single.jsonl');reg=[{**r,'phase':'regression'}for r in old if r['cat']in['A','F']];rs=jl(BASE/'fresh_single.jsonl')+reg;single=[r for group in await asyncio.gather(*(one(i,r)for i,r in enumerate(rs)))for r in group];write('single_replies.jsonl',single);print('SINGLES',len(single),flush=True)
  async def dialog(i,d):
   async with sem:
    hs={t:[]for t in['S1_service','C1_raw','C1_service']};turns={t:[]for t in hs};details={t:[]for t in hs};now=dt.datetime.fromisoformat(d['time']).replace(tzinfo=P.TZ)
    for ti,u in enumerate(d['users']):
     cached={}
     for tag in hs:
      which='S1'if tag=='S1_service'else'C1';h=hs[tag];system=P.build_system_prompt(baseline,now,current_message=u);assert D.build_system_prompt(candidate,now,u,h)==system;key=which+'\n'+json.dumps(h,ensure_ascii=False)
      if key in cached:raw,finish,ms=cached[key];counts['C1_identical_history_reuse']+=1
      else:raw,finish,ms=await gen(which,[{'role':'system','content':system},*h,{'role':'user','content':u}],20263700+i*10+ti);cached[key]=(raw,finish,ms)
      async def regen(m):return(await gen('C1',m,20264700+i*10+ti,.2))[0]
      if tag=='C1_service':reply,src,rule=await D.verify_draft(candidate,u,now,raw,regen,h)
      else:reply,src,rule=(D.urgent_reply(u,h)or raw),'model',''
      h.extend([{'role':'user','content':u},{'role':'assistant','content':reply}]);turns[tag].extend([{'role':'user','text':u},{'role':'eve','text':reply}]);details[tag].append({'user':u,'draft':raw,'reply':reply,'source':src,'rule':rule,'finish_reason':finish,'first_pass_ms':ms})
    return[{**d,'tag':tag,'turns':turns[tag],'turn_details':details[tag],'sources':[r['source']for r in details[tag]]}for tag in hs]
  prior=jl(ROOT/'data/iteration_20261114_s1_demand4/fresh_dialogues.jsonl');ds=jl(BASE/'fresh_dialogues.jsonl')+[{**d,'phase':'regression'}for d in prior];dialogs=[r for group in await asyncio.gather(*(dialog(i,d)for i,d in enumerate(ds)))for r in group];write('dialogue_replies.jsonl',dialogs)
 (BASE/'inference_manifest.json').write_text(json.dumps({'counts':dict(counts),'ordinary_prompts_equal_to_S1':True,'different_weight_generations_independent':True,'C1_draft_reused_only_if_history_identical':True,'raw_and_guarded_separate':True,'real_chat_DB_reads':False,'external_calls':0,'truncated_single_ids':[r['tag']+'/'+r['id']for r in single if r.get('finish_reason')=='length']},indent=2));print('DIALOGUES',len(dialogs),dict(counts),flush=True)
if __name__=='__main__':asyncio.run(main())
