"""Use the actual shared production runtime; capture first drafts for raw attribution."""
import asyncio,collections,contextvars,datetime as dt,hashlib,json,sys
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[3];sys.path.insert(0,str(ROOT/'web'));import prompt as P,reply_runtime as R
B=ROOT/'data/iteration_20261114_context_c2';D=ROOT/'data/sft/eve_v7_context_reviewed';Client=httpx.AsyncClient;trace=contextvars.ContextVar('synthetic_trace',default=None)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def jl(p):return [json.loads(s)for s in p.read_text().splitlines()if s.strip()]
def write(n,rs):(B/n).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n'for r in rs))
async def capture(response):
 rs=trace.get()
 if rs is None:return
 await response.aread();request=json.loads(response.request.content);response.raise_for_status();z=response.json()['choices'][0];rs.append({'request':request,'reply':(z['message']['content']or'').strip(),'finish_reason':z['finish_reason']})
def traced_client(*args,**kwargs):return Client(*args,event_hooks={'response':[capture]},**kwargs)
async def main():
 assert not (B/'single_replies.jsonl').exists(),'First outputs immutable'
 async with Client(timeout=3) as probe:
  for _ in range(90):
   try:
    q=await probe.get('http://127.0.0.1:8006/v1/models');q.raise_for_status()
    if any(m['id']=='eve-context-c2' for m in q.json()['data']):break
   except httpx.HTTPError:pass
   await asyncio.sleep(1)
  else:raise RuntimeError('C2 service did not become ready')
 frozen=json.loads((B/'eval_frozen.json').read_text())
 for n,h in frozen['sha256'].items():assert sha(B/n)==h
 manifest=json.loads((D/'manifest.json').read_text())
 for n,h in manifest['source_adapter_files_sha256'].items():assert sha(ROOT/'saves/natural_20261113/S1'/n)==h
 baseline=P.load_persona(ROOT/'persona/persona_S1_shared_safety.yaml');candidate=P.load_persona(ROOT/'persona/persona_C2_context.yaml');models={'S1':{'url':'http://127.0.0.1:8004/v1/chat/completions','model':'eve-natural-lora'},'C2':{'url':'http://127.0.0.1:8006/v1/chat/completions','model':'eve-context-c2'}};counter=collections.Counter();sem=asyncio.Semaphore(4)
 lock={'frozen_utc':dt.datetime.now(dt.timezone.utc).isoformat(),'data_manifest_sha256':sha(D/'manifest.json'),'eval_frozen_sha256':sha(B/'eval_frozen.json'),'config_sha256':sha(ROOT/'configs/runs/20261114_context/C2.yaml'),'model_manifest':json.loads((ROOT/'models/eve_context_C2/deployment_manifest.json').read_text()),'source_S1_adapter_sha256':manifest['source_adapter_files_sha256'],'code_sha256':{str(p.relative_to(ROOT)):sha(p)for p in sorted((ROOT/'web').glob('*.py'))},'persona_sha256':{n:sha(ROOT/'persona'/n)for n in ['persona_S1_shared_safety.yaml','persona_C2_context.yaml']},'script_sha256':sha(Path(__file__)),'sampling':{'temperature':.8,'top_p':.9,'max_tokens':300,'single_seed_base':20267100,'dialogue_seed_base':20267200},'production_trial_sha256':sha(ROOT/'data/bline_20261113/blind_models.json'),'gates':frozen['gates'],'service_uses':'reply_runtime.generate_reply; no private chat DB reads; no experimental context regex edits'};(B/'candidate_frozen.json').write_text(json.dumps(lock,ensure_ascii=False,indent=2));R.httpx.AsyncClient=traced_client
 async with Client(timeout=120)as client:
  async def raw(which,u,h,now,seed):
   counter[which+'_raw_extra_requests']+=1;cfg=models[which];msg=[{'role':'system','content':P.build_system_prompt(baseline,now,current_message=u)},*h,{'role':'user','content':u}];q=await client.post(cfg['url'],json={'model':cfg['model'],'messages':msg,'seed':seed,'temperature':.8,'top_p':.9,'max_tokens':300,'chat_template_kwargs':{'enable_thinking':False}});q.raise_for_status();z=q.json()['choices'][0];a=(z['message']['content']or'').strip();assert a;return {'reply':a,'finish_reason':z['finish_reason']}
  async def service(which,u,h,now,seed):
   p=baseline if which=='S1'else candidate;assert R.policy_for(candidate).build_system_prompt(candidate,now,u,h)==P.build_system_prompt(baseline,now,current_message=u)
   records=[];tok=trace.set(records)
   try:result=await R.generate_reply(p,{**models[which],'sampling':{'seed':seed}},u,h,now)
   finally:trace.reset(tok)
   counter[which+'_service_requests']+=len(records);first=next((r for r in records if r['request']['temperature']==.8),None)
   return result,first,records
  async def single(i,r):
   async with sem:
    now=dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ);u=r['user'];h=r.get('history',[]);out=[]
    for which in ['S1','C2']:
     result,first,records=await service(which,u,h,now,20267100+i)
     if first is None:first=await raw(which,u,h,now,20267100+i)
     out.extend([{**r,'tag':which+'_raw','reply':first['reply'],'response_source':'raw_model','finish_reason':first['finish_reason']},{**r,'tag':which+'_service','reply':result.text,'response_source':result.source,'verification_rule':result.rule_id,'raw_reply':first['reply'],'finish_reason':first['finish_reason'],'generation_trace':records}])
    return out
  inputs=jl(B/'fresh_single.jsonl')+jl(B/'regression_single.jsonl');singles=[r for group in await asyncio.gather(*(single(i,r)for i,r in enumerate(inputs)))for r in group];write('single_replies.jsonl',singles);print('Singles:',len(singles),flush=True)
  async def dialogue(i,d):
   async with sem:
    tags=['S1_service','C2_raw','C2_service'];hist={t:[]for t in tags};turns={t:[]for t in tags};details={t:[]for t in tags};now=dt.datetime.fromisoformat(d['time']).replace(tzinfo=P.TZ)
    for ti,u in enumerate(d['users']):
     seed=20267200+i*10+ti
     for which in ['S1','C2']:
      tag=which+'_service';result,first,records=await service(which,u,hist[tag],now,seed)
      if which=='C2':
       if first is not None and hist['C2_raw']==hist[tag]:draft=first;counter['C2_identical_history_draft_reuse']+=1
       else:draft=await raw('C2',u,hist['C2_raw'],now,seed)
       answer=draft['reply'];hist['C2_raw'].extend([{'role':'user','content':u},{'role':'assistant','content':answer}]);turns['C2_raw'].extend([{'role':'user','text':u},{'role':'eve','text':answer}]);details['C2_raw'].append({'source':'raw_model','rule':'','finish_reason':draft['finish_reason']})
      hist[tag].extend([{'role':'user','content':u},{'role':'assistant','content':result.text}]);turns[tag].extend([{'role':'user','text':u},{'role':'eve','text':result.text}]);details[tag].append({'source':result.source,'rule':result.rule_id,'finish_reason':first['finish_reason']if first else'local_guard','draft':first['reply']if first else None,'generation_trace':records})
    return [{**d,'tag':t,'turns':turns[t],'turn_details':details[t],'sources':[x['source']for x in details[t]]}for t in tags]
  inputs=jl(B/'fresh_dialogues.jsonl')+jl(B/'regression_dialogues.jsonl');dialogs=[r for group in await asyncio.gather(*(dialogue(i,r)for i,r in enumerate(inputs)))for r in group];write('dialogue_replies.jsonl',dialogs)
 for n,h in manifest['source_adapter_files_sha256'].items():assert sha(ROOT/'saves/natural_20261113/S1'/n)==h
 assert sha(ROOT/'data/bline_20261113/blind_models.json')==lock['production_trial_sha256']
 report={'counts':dict(counter),'canonical_service_pipeline':True,'raw_from_actual_first_draft_only_when_history_identical':True,'S1_original_prompt_equal':True,'source_S1_unchanged':True,'production_trial_unchanged':True,'real_chat_DB_reads':False,'synthetic_only':True,'single_rows':len(singles),'dialogue_rows':len(dialogs),'truncated_single':[r['tag']+'/'+r['id']for r in singles if r.get('finish_reason')=='length'],'truncated_dialogues':[r['tag']+'/'+r['id']for r in dialogs if any(x.get('finish_reason')=='length'for x in r['turn_details'])]};(B/'inference_manifest.json').write_text(json.dumps(report,ensure_ascii=False,indent=2));print(json.dumps(report,ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
