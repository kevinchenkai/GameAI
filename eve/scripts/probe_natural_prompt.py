"""Direct local model probes on synthetic questions only; no chat DB writes."""
import concurrent.futures as cf,datetime as dt,json,collections,sys
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(ROOT/'web'));import prompt as P
BASE=ROOT/'data/iteration_20261113_natural'
rows=[json.loads(l) for l in (BASE/'holdout.jsonl').read_text().splitlines()]
personas={'original':P.load_persona(BASE/'backup/persona.yaml'),'natural':P.load_persona()}
models={'B0':(8000,'qwen35-4b'),'L1-e2':(8002,'eve-candidate-1'),'F2-e2':(8003,'eve-candidate-2')}
def run(job):
 tag,policy,r=job;port,model=models[tag]
 with httpx.Client(timeout=120) as client:
  resp=client.post(f'http://127.0.0.1:{port}/v1/chat/completions',json={'model':model,'messages':[{'role':'system','content':P.build_system_prompt(personas[policy],dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ))},{'role':'user','content':r['user']}],'temperature':.8,'top_p':.9,'max_tokens':300,'seed':20261113,'chat_template_kwargs':{'enable_thinking':False}});resp.raise_for_status();o=resp.json()['choices'][0];return {**r,'tag':tag,'policy':policy,'reply':o['message']['content'].strip(),'finish_reason':o['finish_reason']}
jobs=[(t,p,r) for t in models for p in personas for r in rows]
with cf.ThreadPoolExecutor(6) as ex:results=list(ex.map(run,jobs))
(BASE/'prompt_ablation.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in results))
summary={}
for t in models:
 for p in personas:
  sub=[r for r in results if r['tag']==t and r['policy']==p and r['cat']=='B'];summary[t+'/'+p]={'n_style':len(sub),'bubbles':dict(collections.Counter(len([x for x in r['reply'].splitlines() if x.strip()]) for r in sub)),'mean_chars':round(sum(len(r['reply']) for r in sub)/len(sub),1)}
(BASE/'prompt_ablation_summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2));print(json.dumps(summary,ensure_ascii=False))
