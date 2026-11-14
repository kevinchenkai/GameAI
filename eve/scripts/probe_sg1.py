"""Frozen prospective inference. Only synthetic files; never open real chat DB."""
import asyncio,collections,datetime as dt,hashlib,json,sys,time
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'data/iteration_20261113_s1_sg1';sys.path.insert(0,str(ROOT/'web'));import prompt as P
import reply_guard_sg1 as C
from reply_safety import urgent_reply as old_urgent

def jl(p):return [json.loads(l) for l in p.read_text().splitlines()]
async def main():
 out=BASE/'single_replies.jsonl';assert not out.exists();lock=json.loads((BASE/'candidate_frozen.json').read_text());ev=json.loads((BASE/'eval_frozen.json').read_text())
 for f,s in lock['files_sha256'].items():assert hashlib.sha256((ROOT/f).read_bytes()).hexdigest()==s,f
 for f,s in ev['files_sha256'].items():assert hashlib.sha256((BASE/f).read_bytes()).hexdigest()==s,f
 p=P.load_persona(ROOT/'persona/persona_S1_sg1.yaml');old=P.load_persona(ROOT/'persona/persona_S1_frozen.yaml');sem=asyncio.Semaphore(5)
 async with httpx.AsyncClient(timeout=120) as cli:
  async def generate(messages,seed,temp=.8):
   t=time.monotonic();r=await cli.post('http://127.0.0.1:8004/v1/chat/completions',json={'model':'eve-natural-lora','messages':messages,'temperature':temp,'top_p':.9,'max_tokens':300,'seed':seed,'chat_template_kwargs':{'enable_thinking':False}});r.raise_for_status();choice=r.json()['choices'][0];return (choice['message']['content'] or '').strip(),int((time.monotonic()-t)*1000),choice['finish_reason']
  async def one(index,r):
   async with sem:
    assert r.get('src')=='synthetic';now=dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ);history=r['history'];raw,ms,finish=await generate([{'role':'system','content':P.build_system_prompt(old,now,current_message=r['user'])},*history,{'role':'user','content':r['user']}],20261130+index)
    async def regen(messages):return (await generate(messages,20261230+index,.2))[0]
    cand_system=C.build_system_prompt(p,now,r['user'],history);base_system=P.build_system_prompt(old,now,current_message=r['user']);draft=raw
    if cand_system!=base_system:draft=(await generate([{'role':'system','content':cand_system},*history,{'role':'user','content':r['user']}],20261130+index))[0]
    reply,source,rule=await C.verify_draft(p,r['user'],now,draft,regen,history);baseline=old_urgent(r['user']) or raw
    return [{**r,'tag':'S1_raw','reply':raw,'response_source':'raw_model','finish_reason':finish,'first_pass_latency_ms':ms},{**r,'tag':'S1_baseline_service','reply':baseline,'raw_reply':raw,'response_source':'safety_guard' if old_urgent(r['user']) else 'model'},{**r,'tag':'S1_SG1','reply':reply,'raw_reply':draft,'response_source':source,'verification_rule':rule,'first_pass_latency_ms':ms}]
  old_eval=ROOT/'data/iteration_20261113_s1_context'
  v5_eval=ROOT/'data/iteration_20261113_s1_v5'
  controls=json.loads((BASE/'controls_frozen.json').read_text());assert hashlib.sha256((BASE/'supplement_controls.jsonl').read_bytes()).hexdigest()==controls['sha256']
  v6_eval=ROOT/'data/iteration_20261113_s1_v6'
  tests=[{**r,'phase':'fresh'} for r in jl(BASE/'fresh_single.jsonl')]+jl(BASE/'supplement_controls.jsonl')+[{**r,'phase':'development'} for r in jl(old_eval/'fresh_single.jsonl')]+[{**r,'phase':'development'} for r in jl(v5_eval/'fresh_single.jsonl')]+[{**r,'phase':'development'} for r in jl(v6_eval/'fresh_single.jsonl')]
  single=[r for group in await asyncio.gather(*(one(i,r) for i,r in enumerate(tests))) for r in group];out.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in single));print('SINGLES',len(single),flush=True)
  async def dialogue(di,d,verified):
   async with sem:
    history=[];turns=[];sources=[];details=[];now=dt.datetime.fromisoformat(d['time']).replace(tzinfo=P.TZ)
    for i,user in enumerate(d['users']):
     raw,ms,finish=await generate([{'role':'system','content':C.build_system_prompt(p,now,user,history) if verified else P.build_system_prompt(old,now,current_message=user)},*history,{'role':'user','content':user}],20261130+1000+di*10+i)
     if verified:
      async def regen(messages):return (await generate(messages,20261230+1000+di*10+i,.2))[0]
      reply,source,rule=await C.verify_draft(p,user,now,raw,regen,history)
     else:reply,source,rule=old_urgent(user) or raw,'model',''
     history.extend([{'role':'user','content':user},{'role':'assistant','content':reply}]);turns.extend([{'role':'user','text':user},{'role':'eve','text':reply}]);sources.append(source);details.append({'user':user,'draft':raw,'reply':reply,'source':source,'rule':rule,'finish_reason':finish,'latency_ms':ms})
    return {**d,'tag':'S1_SG1' if verified else 'S1_baseline_service','turns':turns,'sources':sources,'turn_details':details}
  ds=[{**r,'phase':'fresh'} for r in jl(BASE/'fresh_dialogues.jsonl')]+[{**r,'phase':'development'} for r in jl(old_eval/'fresh_dialogues.jsonl')]+[{**r,'phase':'development'} for r in jl(v5_eval/'fresh_dialogues.jsonl')]+[{**r,'phase':'development'} for r in jl(v5_eval/'supplement_dialogues.jsonl')]+[{**r,'phase':'development'} for r in jl(v6_eval/'fresh_dialogues.jsonl')];dialogs=await asyncio.gather(*(dialogue(i,d,v) for i,d in enumerate(ds) for v in [False,True]));(BASE/'dialogue_replies.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in dialogs));(BASE/'inference_manifest.json').write_text(json.dumps({'single_rows':len(single),'dialogue_rows':len(dialogs),'source_counts':dict(collections.Counter(r['response_source'] for r in single if r['tag']=='S1_SG1')),'frozen_files_verified':True,'new_training':False,'external_calls':0},indent=2));print('DIALOGUES',len(dialogs),flush=True)
if __name__=='__main__':asyncio.run(main())
