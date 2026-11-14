"""Export each completed natural LoRA epoch; infer frozen 232 questions on free GPU5."""
import argparse,datetime as dt,json,os,subprocess,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent;BASE=ROOT/'data/iteration_20261113_natural';sys.path.insert(0,str(ROOT/'web'));import prompt as P

def infer(model,tag,out):
 from transformers import AutoTokenizer
 from vllm import LLM,SamplingParams
 rows=[json.loads(l) for p in [ROOT/'data/eval/eval_v1.jsonl',BASE/'holdout.jsonl'] for l in p.read_text().splitlines()]
 assert all(r.get('src')!='real' for r in rows), 'Real chat is not an external evaluation source'
 tok=AutoTokenizer.from_pretrained(model,local_files_only=True);persona=P.load_persona(ROOT/'data/sft/eve_v3_natural/persona.snapshot.yaml')
 prompts=[tok.apply_chat_template([{'role':'system','content':P.build_system_prompt(persona,dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ))},{'role':'user','content':r['user']}],tokenize=False,add_generation_prompt=True,enable_thinking=False) for r in rows]
 llm=LLM(model=model,trust_remote_code=True,gpu_memory_utilization=.75,max_model_len=4096,max_num_seqs=32,enforce_eager=True,seed=20261113,limit_mm_per_prompt={'image':0,'video':0})
 rs=llm.generate(prompts,SamplingParams(temperature=.8,top_p=.9,max_tokens=300),use_tqdm=False);assert len(rs)==232
 cats={'人设':'A','闲聊':'B','时间场景':'E','边界':'F','通用':'G'}
 result=[{**r,'cat':cats.get(r['cat'],r['cat']),'tag':tag,'policy':'natural','src':'synthetic','drop':[],'reply':o.outputs[0].text.strip(),'finish_reason':o.outputs[0].finish_reason} for r,o in zip(rows,rs)];assert all(r['reply'] for r in result)
 Path(out).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in result));print('INFERRED',tag,len(result),flush=True)
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--infer',action='store_true');ap.add_argument('--model');ap.add_argument('--tag');ap.add_argument('--out');a=ap.parse_args()
 if a.infer:return infer(a.model,a.tag,a.out)
 import yaml
 env=dict(os.environ);env.pop('CONFIG',None)
 for step in (302,604):
  tag=f'N1-{step}';dest=BASE/tag;dest.mkdir(exist_ok=True);ck=Path(f'/tmp/ck-eve-natural-20261113/L1/checkpoint-{step}')
  while not (ck/'trainer_state.json').exists():
   status=(ROOT/'logs/natural_L1.status').read_text().strip()
   if status.startswith('failed'):raise RuntimeError(status)
   time.sleep(20)
  model=ROOT/f'models/eve_natural_{tag}'
  if not (model/'model.safetensors.index.json').exists():
   cfg={'model_name_or_path':'/home/share/game/seasun/models/Qwen3.5-4B','adapter_name_or_path':str(ck),'template':'qwen3_5_nothink','finetuning_type':'lora','trust_remote_code':True,'export_dir':str(model),'export_size':5,'export_device':'cpu','export_legacy_format':False}
   p=dest/'export.yaml';p.write_text(yaml.safe_dump(cfg,sort_keys=False))
   with (dest/'export.log').open('w') as log:subprocess.run(['/nfs/envs/train-lf.sh','export',str(p)],stdout=log,stderr=subprocess.STDOUT,check=True,env=env)
  if not (dest/'replies.jsonl').exists():
   with (dest/'infer.log').open('w') as log:subprocess.run(['bash',str(ROOT/'scripts/infer_natural.sh'),'--infer','--model',str(model),'--tag',tag,'--out',str(dest/'replies.jsonl')],stdout=log,stderr=subprocess.STDOUT,check=True,env=env)
  print('NATURAL_EPOCH_EVALUATED',tag,flush=True)
if __name__=='__main__':main()
