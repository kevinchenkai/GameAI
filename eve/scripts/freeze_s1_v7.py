import datetime as dt,hashlib,json,sys
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'web'));import prompt as P,reply_guard_s1_v7 as S
b=ROOT/'data/iteration_20261113_s1_v7';b.mkdir(exist_ok=True);assert not (b/'candidate_frozen.json').exists();p=P.load_persona(ROOT/'persona/persona_S1_frozen.yaml');q={**p,'relationship':dict(p['relationship']),'verified_replies':True,'verification_policy_version':7};q['relationship']['shared_moments']=[x.replace('你看哭了','Eve看哭了') for x in p['relationship']['shared_moments']];dest=ROOT/'persona/persona_S1_context_v7.yaml';assert not dest.exists();dest.write_text(yaml.safe_dump(q,allow_unicode=True,sort_keys=False));assert q['style']==p['style'];n=0
for hour in [2,6,9,12,16,20,23]:
 for msg in ['普通分享','你做什么工作','我今天心情不错','接着刚才聊吧']:
  now=dt.datetime(2026,11,13,hour,tzinfo=P.TZ);assert S.build_system_prompt(q,now,msg)==P.build_system_prompt(p,now,current_message=msg).replace('你看哭了','Eve看哭了');n+=1
old=json.loads((ROOT/'data/iteration_20261113_s1_v5/candidate_frozen.json').read_text());old.update(candidate='S1 v7: independent failures repaired; social/immediate presence + normal-context and gift subject guards',version=7,persona='persona/persona_S1_context_v7.yaml',frozen_utc=dt.datetime.now(dt.timezone.utc).isoformat(),base_prompt=f'Style list unchanged; {n} checks only normalize ambiguous first-date pronoun to Eve; sparse focus on explicit corrections',v5_known_failures_preserved=True)
files=['web/prompt.py','web/reply_quality.py','web/reply_quality_followup.py','web/reply_guard_context.py','web/reply_guard_s1_v7.py','persona/persona_S1_frozen.yaml','persona/persona_S1_context_v7.yaml'];old['files_sha256']={f:hashlib.sha256((ROOT/f).read_bytes()).hexdigest() for f in files};(b/'candidate_frozen.json').write_text(json.dumps(old,ensure_ascii=False,indent=2));print('V7 frozen; S1 weights/style unchanged, first-date subject clarified')
