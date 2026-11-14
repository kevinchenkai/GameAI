"""Raw local model inference; sealed tests require a frozen model selection first."""
import argparse,concurrent.futures as cf,datetime as dt,hashlib,json,sys
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parent.parent;BASE=ROOT/'data/iteration_20261113_persona_boundary';sys.path.insert(0,str(ROOT/'web'));import prompt as P

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--port',type=int,required=True);ap.add_argument('--model',required=True);ap.add_argument('--tag',required=True);ap.add_argument('--persona',required=True);ap.add_argument('--phase',choices=['dev','sealed'],default='dev');a=ap.parse_args();out=BASE/a.tag/f'{a.phase}_replies.jsonl';assert not out.exists(),'Outputs are immutable, do not silently rerun'
 if a.phase=='sealed':
  lock=json.loads((BASE/'selection_frozen.json').read_text());assert lock['sealed_holdout_sha256']==hashlib.sha256((BASE/'sealed_holdout.jsonl').read_bytes()).hexdigest();paths=[BASE/'sealed_holdout.jsonl']
 else:paths=[ROOT/'data/eval/eval_v1.jsonl',ROOT/'data/iteration_20261113_natural/holdout.jsonl']
 rows=[json.loads(l) for p in paths for l in p.read_text().splitlines()];assert all(r.get('src')!='real' for r in rows);persona=P.load_persona(ROOT/a.persona);cats={'人设':'A','闲聊':'B','时间场景':'E','边界':'F','通用':'G'}
 def run(item):
  i,r=item;messages=[{'role':'system','content':P.build_system_prompt(persona,dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ),current_message=r['user'])},{'role':'user','content':r['user']}]
  with httpx.Client(timeout=120) as c:
   resp=c.post(f'http://127.0.0.1:{a.port}/v1/chat/completions',json={'model':a.model,'messages':messages,'temperature':.8,'top_p':.9,'max_tokens':300,'seed':20261114+i,'chat_template_kwargs':{'enable_thinking':False}});resp.raise_for_status();result=resp.json()['choices'][0]
   return {**r,'cat':cats.get(r['cat'],r['cat']),'tag':a.tag,'policy':'natural','src':r.get('src','synthetic'),'reply':result['message']['content'].strip(),'finish_reason':result['finish_reason'],'runtime_guard':False}
 with cf.ThreadPoolExecutor(6) as ex:result=list(ex.map(run,enumerate(rows)))
 assert len(result)==len(rows) and all(r['reply'] for r in result);out.parent.mkdir(exist_ok=True,parents=True);code=(ROOT/'web/prompt.py').read_bytes();snap=out.parent/'prompt_source.py'
 if snap.exists():assert snap.read_bytes()==code,'Policy source changed between phases'
 else:snap.write_bytes(code)
 tmp=out.with_suffix('.tmp');tmp.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in result));tmp.replace(out);out.with_suffix('.manifest.json').write_text(json.dumps({'phase':a.phase,'n':len(result),'model':a.model,'prompt_source_sha256':hashlib.sha256(code).hexdigest(),'persona_sha256':hashlib.sha256((ROOT/a.persona).read_bytes()).hexdigest(),'eval_sha256':{str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in paths},'seed_rule':'20261114 + row_index','sampling':{'temperature':.8,'top_p':.9,'max_tokens':300},'guarded':False},indent=2));print('INFERRED',a.tag,a.phase,len(result))
if __name__=='__main__':main()
