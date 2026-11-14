"""Prepare an isolated S1 candidate without modifying ordinary-chat prompts."""
import datetime as dt,hashlib,json,sys
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'web'));import prompt as P
base=ROOT/'persona/persona_S1_frozen.yaml';out=ROOT/'persona/persona_S1_guarded.yaml';assert not out.exists(),'Immutable candidate already prepared'
p=P.load_persona(base);guarded={**p,'verified_replies':True,'verification_policy_version':3};out.write_text(yaml.safe_dump(guarded,allow_unicode=True,sort_keys=False))
checks=0
for hour in [2,6,9,12,16,20,23]:
 for msg in ['随便聊聊天','你做什么工作','我在天台边缘','你妈妈最近好吗']:
  now=dt.datetime(2026,11,13,hour,tzinfo=P.TZ);assert P.build_system_prompt(p,now,current_message=msg)==P.build_system_prompt(guarded,now,current_message=msg);checks+=1
b=ROOT/'data/iteration_20261113_blind2';b.mkdir(exist_ok=True);manifest={'base_weights':'eve-natural-lora / S1 unchanged','base_persona_sha256':hashlib.sha256(base.read_bytes()).hexdigest(),'candidate_persona_sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'ordinary_prompt_byte_equal_checks':checks,'new_flags':['verified_replies=true','verification_policy_version=3'],'focused_grounding':False,'new_training':False,'published':False,'independent_acceptance':False};(b/'s1_guarded_candidate.json').write_text(json.dumps(manifest,indent=2));print(manifest)
