import datetime as dt,hashlib,json,sys
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'web'));import prompt as P,reply_guard_s1 as S
b=ROOT/'data/iteration_20261113_s1_v5';b.mkdir(exist_ok=True);assert not (b/'candidate_frozen.json').exists();p=P.load_persona(ROOT/'persona/persona_S1_frozen.yaml');q={**p,'verified_replies':True,'verification_policy_version':5};dest=ROOT/'persona/persona_S1_context_v5.yaml';assert not dest.exists();dest.write_text(yaml.safe_dump(q,allow_unicode=True,sort_keys=False));n=0
for hour in [2,6,9,12,16,20,23]:
 for msg in ['普通分享','你做什么工作','我今天心情不错','接着刚才聊吧']:
  now=dt.datetime(2026,11,13,hour,tzinfo=P.TZ);assert S.build_system_prompt(q,now,msg)==P.build_system_prompt(p,now,current_message=msg);n+=1
old=json.loads((ROOT/'data/iteration_20261113_s1_context/candidate_frozen.json').read_text());old.update(candidate='S1 v5: fact intent routing + contextual guard + sparse correction focus',version=5,persona='persona/persona_S1_context_v5.yaml',frozen_utc=dt.datetime.now(dt.timezone.utc).isoformat(),base_prompt=f'S1 unchanged on {n} ordinary checks; one contextual line on explicit topic corrections only',v4_failed_and_preserved=True)
files=['web/prompt.py','web/reply_quality.py','web/reply_quality_followup.py','web/reply_guard_context.py','web/reply_guard_s1.py','persona/persona_S1_frozen.yaml','persona/persona_S1_context_v5.yaml'];old['files_sha256']={f:hashlib.sha256((ROOT/f).read_bytes()).hexdigest() for f in files};(b/'candidate_frozen.json').write_text(json.dumps(old,ensure_ascii=False,indent=2));print('V5 frozen',old['files_sha256']['web/reply_guard_s1.py'])
