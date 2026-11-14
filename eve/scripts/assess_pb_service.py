"""Apply local verification to immutable raw synthetic drafts; retain provenance."""
import argparse,asyncio,collections,datetime as dt,hashlib,json,sys
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'web'));import prompt as P
from reply_quality import verify_draft
async def main():
 ap=argparse.ArgumentParser();ap.add_argument('--input',required=True);ap.add_argument('--out',required=True);ap.add_argument('--tag',required=True);ap.add_argument('--persona',required=True);ap.add_argument('--port',type=int,required=True);ap.add_argument('--model',required=True);a=ap.parse_args();src=ROOT/a.input;out=ROOT/a.out;assert not out.exists();rows=[json.loads(x) for x in src.read_text().splitlines()];assert all(r.get('src')!='real' for r in rows);p=P.load_persona(ROOT/a.persona);sem=asyncio.Semaphore(6)
 async with httpx.AsyncClient(timeout=120) as cli:
  async def run(r):
   async with sem:
    async def regen(messages):
     resp=await cli.post(f'http://127.0.0.1:{a.port}/v1/chat/completions',json={'model':a.model,'messages':messages,'temperature':.2,'max_tokens':300,'seed':20261115,'chat_template_kwargs':{'enable_thinking':False}});resp.raise_for_status();return resp.json()['choices'][0]['message']['content'] or ''
    reply,source,rule=await verify_draft(p,r['user'],dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ),r['reply'],regen)
    return {**r,'raw_tag':r['tag'],'tag':a.tag,'raw_reply':r['reply'],'reply':reply,'runtime_guard':True,'response_source':source,'verification_rule':rule}
  result=await asyncio.gather(*[run(r) for r in rows])
 out.parent.mkdir(exist_ok=True,parents=True);out.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in result));sources=dict(collections.Counter(r['response_source'] for r in result));manifest={'n':len(result),'sources':sources,'input_sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'persona_sha256':hashlib.sha256((ROOT/a.persona).read_bytes()).hexdigest(),'verifier_sha256':hashlib.sha256((ROOT/'web/reply_quality.py').read_bytes()).hexdigest(),'repair_max':1,'repair_model':a.model};out.with_suffix('.manifest.json').write_text(json.dumps(manifest,indent=2));print(a.tag,manifest)
if __name__=='__main__':asyncio.run(main())
