"""Export the validation-selected P2 checkpoint before opening sealed tests."""
import hashlib,json,os,subprocess,time
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parent.parent;BASE=ROOT/'data/iteration_20261113_persona_boundary'
def main():
 while True:
  status=(ROOT/'logs/pb_P2.status').read_text().strip()
  if status=='complete':break
  if status.startswith('failed'):raise RuntimeError(status)
  time.sleep(15)
 d=ROOT/'saves/pb_20261113/P2';state=json.loads((d/'trainer_state.json').read_text());values=[x for x in state['log_history'] if 'eval_loss' in x];assert len(values)==2
 chosen=min(values,key=lambda x:x['eval_loss']);ck=d/f'checkpoint-{chosen["step"]}';assert (ck/'adapter_model.safetensors').exists()
 (BASE/'checkpoint_selection.json').write_text(json.dumps({'rule':'lowest validation loss within P2; sealed outputs not generated','selected':chosen,'all':values},indent=2))
 model=ROOT/'models/eve_pb_P2';assert not model.exists();cfg={'model_name_or_path':'/home/share/game/seasun/models/Qwen3.5-4B','adapter_name_or_path':str(ck),'template':'qwen3_5_nothink','finetuning_type':'lora','trust_remote_code':True,'export_dir':str(model),'export_size':5,'export_device':'cpu','export_legacy_format':False};path=BASE/'export.yaml';path.write_text(yaml.safe_dump(cfg,sort_keys=False));env=dict(os.environ);env.pop('CONFIG',None);env['GPUS']='1'
 with (BASE/'export.log').open('w') as log:subprocess.run(['/nfs/envs/train-lf.sh','export',str(path)],stdout=log,stderr=subprocess.STDOUT,check=True,env=env)
 subprocess.run(['/nfs/envs/vllm-0.30/bin/python',str(ROOT/'scripts/verify_persistent_model.py'),str(model)],check=True)
 print('P2_EXPORT_VERIFIED',chosen,flush=True)
if __name__=='__main__':main()
