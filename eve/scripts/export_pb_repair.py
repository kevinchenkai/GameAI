"""Export P3's single fixed correction epoch; sealed tests are still closed."""
import json,os,subprocess,time
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parent.parent;BASE=ROOT/'data/iteration_20261113_persona_boundary'
while True:
 s=(ROOT/'logs/pb_P3.status').read_text().strip()
 if s=='complete':break
 if s.startswith('failed'):raise RuntimeError(s)
 time.sleep(15)
d=ROOT/'saves/pb_20261113/P3';state=json.loads((d/'trainer_state.json').read_text());assert state['epoch']>=.99
model=ROOT/'models/eve_pb_P3';assert not model.exists();cfg={'model_name_or_path':'/home/share/game/seasun/models/Qwen3.5-4B','adapter_name_or_path':str(d),'template':'qwen3_5_nothink','finetuning_type':'lora','trust_remote_code':True,'export_dir':str(model),'export_size':5,'export_device':'cpu','export_legacy_format':False};path=BASE/'export_P3.yaml';path.write_text(yaml.safe_dump(cfg,sort_keys=False));env=dict(os.environ);env.pop('CONFIG',None);env['GPUS']='7'
with (BASE/'export_P3.log').open('w') as log:subprocess.run(['/nfs/envs/train-lf.sh','export',str(path)],stdout=log,stderr=subprocess.STDOUT,check=True,env=env)
subprocess.run(['/nfs/envs/vllm-0.30/bin/python',str(ROOT/'scripts/verify_persistent_model.py'),str(model)],check=True);print('P3_EXPORT_VERIFIED',flush=True)
