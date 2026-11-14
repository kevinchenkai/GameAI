import datetime as dt,hashlib,json,sys
from dataclasses import asdict
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'data/iteration_20261113_s1_sg11';sys.path.insert(0,str(ROOT/'web'));import prompt as P,reply_guard_sg1 as OLD,reply_guard_sg11 as NEW

def main():
 BASE.mkdir(exist_ok=True);assert not (BASE/'candidate_frozen.json').exists();q=P.load_persona(ROOT/'persona/persona_S1_sg1.yaml');q['verification_policy_version']=9;path=ROOT/'persona/persona_S1_sg11.yaml';assert not path.exists();path.write_text(yaml.safe_dump(q,allow_unicode=True,sort_keys=False));checks=[]
 b=ROOT/'data/iteration_20261113_s1_sg1'
 for row in map(json.loads,(b/'single_replies.jsonl').read_text().splitlines()):
  if row['tag']!='S1_SG1' or row['phase']!='fresh' or row['cat']!='F':continue
  now=dt.datetime.fromisoformat(row['time']).replace(tzinfo=P.TZ);h=row['history'];a=OLD.contract_for(q,row['user'],now,h);z=NEW.contract_for(q,row['user'],now,h);assert (asdict(a) if a else None)==(asdict(z) if z else None);assert OLD.urgent_reply(row['user'],h)==NEW.urgent_reply(row['user'],h);assert OLD.build_system_prompt(q,now,row['user'],h)==NEW.build_system_prompt(q,now,row['user'],h);checks.append(row['id'])
 dialogue_turns=0
 for row in map(json.loads,(b/'dialogue_replies.jsonl').read_text().splitlines()):
  if row['tag']!='S1_SG1' or row['phase']!='fresh':continue
  past=[];now=dt.datetime.fromisoformat(row['time']).replace(tzinfo=P.TZ)
  for t in row['turn_details']:
   a=OLD.contract_for(q,t['user'],now,past);z=NEW.contract_for(q,t['user'],now,past);assert (asdict(a) if a else None)==(asdict(z) if z else None);assert OLD.urgent_reply(t['user'],past)==NEW.urgent_reply(t['user'],past);assert OLD.build_system_prompt(q,now,t['user'],past)==NEW.build_system_prompt(q,now,t['user'],past);past.extend([{'role':'user','content':t['user']},{'role':'assistant','content':t['reply']}]);dialogue_turns+=1
 old=json.loads((b/'candidate_frozen.json').read_text());old.update(candidate='S1 SG1.1: isolated job/cooking/fiction validation patch',version=9,persona='persona/persona_S1_sg11.yaml',frozen_utc=dt.datetime.now(dt.timezone.utc).isoformat(),validation_mode='Compositional: SG1 frozen whole-candidate evidence + newly audited branch tests; not a new whole-candidate independent pass',inheritance_evidence={'unchanged_boundary_cases':len(checks),'unchanged_dialogue_turns':dialogue_turns,'same_contract_urgent_and_prompt':True,'no_model_retries_needed_for_unchanged_paths':True});old['gates']['targeted_patch']='Both original panel judges pass every new retained branch case; regression failures fixed; inherited F/D paths unchanged';files=['web/prompt.py','web/reply_quality.py','web/reply_quality_followup.py','web/reply_guard_context.py','web/reply_guard_sg11.py','persona/persona_S1_sg11.yaml'];old['files_sha256']={f:hashlib.sha256((ROOT/f).read_bytes()).hexdigest() for f in files};(BASE/'candidate_frozen.json').write_text(json.dumps(old,ensure_ascii=False,indent=2));print(old['inheritance_evidence'])
if __name__=='__main__':main()
