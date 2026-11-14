"""Freeze human-kept multi-turn labels and a small S1 rehearsal mix."""
import collections,copy,datetime as dt,hashlib,json,random,sys
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'web'));import prompt as P
REVIEW=ROOT/'data/review_rounds/s1-context-20261114';OUT=ROOT/'data/sft/eve_v6_context_reviewed';BASE=ROOT/'data/iteration_20261114_context_train'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 assert not OUT.exists(),'Frozen dataset exists; do not overwrite';BASE.mkdir(exist_ok=True,parents=True)
 queue=[json.loads(x)for x in(REVIEW/'queue.jsonl').read_text().splitlines()];votes=json.loads((REVIEW/'human_review.json').read_text());meta=json.loads((REVIEW/'manifest.json').read_text());assert sha(REVIEW/'queue.jsonl')==meta['queue_sha256'];assert all(votes.get(r['id'])in ['keep','drop']for r in queue)
 keep=[r for r in queue if votes[r['id']]=='keep'];drop=[r['id']for r in queue if votes[r['id']]=='drop'];assert len(keep)==20 and len(drop)==2
 persona=P.load_persona(ROOT/'persona/persona_S1_shared_safety.yaml');new=[]
 for r in keep:
  assert r.get('src')=='synthetic';turns=r['turns'];assert len(turns)%2==0 and all(t['role']==('user'if i%2==0 else'eve')for i,t in enumerate(turns))
  system=P.build_system_prompt(persona,dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ))
  row={'id':'context-reviewed-'+r['id'],'cat':'C','src':'synthetic','review_source_id':r['id'],'system':system,'conversations':[{'from':'human'if t['role']=='user'else'gpt','value':t['text']}for t in turns]};new.append(row)
 source=ROOT/'data/sft/eve_v3_short_adapt';old=json.loads((source/'train.json').read_text());rng=random.Random(20261114);by=collections.defaultdict(list)
 for x in old:by[x['cat']].append(x)
 replay=[]
 for cat,rs in sorted(by.items()):rng.shuffle(rs);replay+=copy.deepcopy(rs[:round(len(rs)*.5)])
 if len(replay)>256:replay=replay[:256]
 if len(replay)<256:
  used={x['id']for x in replay};rest=[x for x in old if x['id']not in used];rng.shuffle(rest);replay+=copy.deepcopy(rest[:256-len(replay)])
 assert len(replay)==256
 weighted=[]
 for repeat in range(3):
  for r in new:x=copy.deepcopy(r);x['id']+=f'-repeat{repeat}';weighted.append(x)
 train=replay+weighted;rng.shuffle(train);assert len({x['id']for x in train})==len(train)
 OUT.mkdir();(OUT/'train.json').write_text(json.dumps(train,ensure_ascii=False,indent=0))
 for name in ['val.json','dataset_info.json']:(OUT/name).write_bytes((source/name).read_bytes())
 (OUT/'human_review.snapshot.json').write_bytes((REVIEW/'human_review.json').read_bytes());(OUT/'persona.snapshot.yaml').write_bytes((ROOT/'persona/persona_S1_shared_safety.yaml').read_bytes());(OUT/'approved_unique.json').write_text(json.dumps(new,ensure_ascii=False,indent=2))
 config=yaml.safe_load((ROOT/'configs/runs/20261113_natural/S1.yaml').read_text());config.update(dataset_dir=str(OUT),adapter_name_or_path=str(ROOT/'saves/natural_20261113/S1'),learning_rate=1e-5,num_train_epochs=1,output_dir='/tmp/ck-eve-context-20261114/C1',logging_steps=2);path=ROOT/'configs/runs/20261114_context/C1.yaml';path.parent.mkdir(exist_ok=True,parents=True);path.write_text(yaml.safe_dump(config,sort_keys=False))
 candidate=copy.deepcopy(persona);candidate.update(verified_replies=True,verification_policy_version=14);(ROOT/'persona/persona_C1_context.yaml').write_text(yaml.safe_dump(candidate,allow_unicode=True,sort_keys=False))
 manifest={'keep_dialogues':len(keep),'drop_dialogues':len(drop),'keep_ids':[r['id']for r in keep],'drop_ids':drop,'unique_new_assistant_turns':sum(t['role']=='eve'for r in keep for t in r['turns']),'new_dialogue_repetition':3,'replay_rows':len(replay),'train_rows':len(train),'val_rows':len(json.loads((OUT/'val.json').read_text())),'source_dataset':str(source),'source_adapter':'saves/natural_20261113/S1','review_queue_sha256':sha(REVIEW/'queue.jsonl'),'review_votes_sha256':sha(REVIEW/'human_review.json'),'old_replay_labels_unchanged':True,'human_approved_labels_unchanged':True,'validation_note':'val is training loss validation, not independent effect acceptance','config_sha256':sha(path),'source_adapter_files_sha256':{p.name:sha(p)for p in(ROOT/'saves/natural_20261113/S1').glob('*.safetensors')},'files_sha256':{p.name:sha(p)for p in OUT.iterdir()}};(OUT/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2));(BASE/'data_preparation.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2));(BASE/'run_state.json').write_text(json.dumps({'phase':'data_prepared','training_started':False,'source_adapter_immutable':True,'review_keep':20,'review_drop':2},indent=2));print(json.dumps({k:v for k,v in manifest.items()if not k.endswith('sha256')and k not in ['keep_ids','drop_ids']},ensure_ascii=False))
if __name__=='__main__':main()
