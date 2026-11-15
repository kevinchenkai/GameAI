"""C2 preparation and frozen-data audit. See the run manifest for actual inputs."""
import argparse,collections,copy,datetime as dt,hashlib,json,math,random,sys
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[3];sys.path[:0]=[str(ROOT/'web'),str(ROOT/'scripts')]
import prompt as P
B=ROOT/'data/iteration_20261114_context_c2';D=ROOT/'data/sft/eve_v7_context_reviewed';REVIEW=ROOT/'data/review_rounds/s1-repair-20261114'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def jl(p):return [json.loads(s)for s in p.read_text().splitlines()if s.strip()]
def dump(p,r):p.write_text(json.dumps(r,ensure_ascii=False,indent=2))
def prepare():
 assert not D.exists(),'Never overwrite frozen data';B.mkdir(parents=True,exist_ok=True);meta=json.loads((REVIEW/'manifest.json').read_text());assert sha(REVIEW/'queue.jsonl')==meta['queue_sha256'];rows=jl(REVIEW/'queue.jsonl');votes=json.loads((REVIEW/'human_review.json').read_text());assert len(rows)==32 and all(votes.get(r['id'])in['keep','drop']for r in rows)
 kept=[r for r in rows if votes[r['id']]=='keep'];dropped=[r['id']for r in rows if votes[r['id']]=='drop'];assert len(kept)==27 and len(dropped)==5
 persona=P.load_persona(ROOT/'persona/persona_S1_shared_safety.yaml');new=[]
 for r in kept:
  assert r['src']=='synthetic';ts=r['turns'];assert len(ts)%2==0 and all(t['role']==('user'if i%2==0 else'eve')for i,t in enumerate(ts))
  new.append({'id':'repair-reviewed-'+r['id'],'cat':'C','src':'synthetic','review_source_id':r['id'],'system':P.build_system_prompt(persona,dt.datetime.fromisoformat(r['time']).replace(tzinfo=P.TZ)),'conversations':[{'from':'human'if t['role']=='user'else'gpt','value':t['text']}for t in ts]})
 previous=ROOT/'data/sft/eve_v6_context_reviewed';old=json.loads((previous/'approved_unique.json').read_text());assert len(old)==20
 # All original labels and systems are preserved, no repeat weighting.
 source=ROOT/'data/sft/eve_v3_short_adapt';replay=json.loads((source/'train.json').read_text());assert len(replay)==512
 train=copy.deepcopy(replay+old+new);random.Random(2026111402).shuffle(train);assert len(train)==len({r['id']for r in train})==559
 D.mkdir();dump(D/'train.json',train)
 for f in ['val.json','dataset_info.json']:(D/f).write_bytes((source/f).read_bytes())
 (D/'human_review.snapshot.json').write_bytes((REVIEW/'human_review.json').read_bytes());(D/'previous_review.snapshot.json').write_bytes((previous/'human_review.snapshot.json').read_bytes());(D/'persona.snapshot.yaml').write_bytes((ROOT/'persona/persona_S1_shared_safety.yaml').read_bytes());dump(D/'approved_unique.json',old+new)
 cfg=yaml.safe_load((ROOT/'configs/runs/20261114_context/C1.yaml').read_text());cfg.update(dataset_dir=str(D),learning_rate=5e-6,output_dir='/tmp/ck-eve-context-20261114/C2',num_train_epochs=1);config=ROOT/'configs/runs/20261114_context/C2.yaml';config.write_text(yaml.safe_dump(cfg,sort_keys=False))
 cand=copy.deepcopy(persona);cand.update(verified_replies=True,verification_policy_version=14);(ROOT/'persona/persona_C2_context.yaml').write_text(yaml.safe_dump(cand,allow_unicode=True,sort_keys=False))
 m={'candidate':'C2','parent':'saves/natural_20261113/S1','C1_not_parent':True,'new_keep_dialogues':len(new),'new_drop_dialogues':len(dropped),'keep_ids':[r['id']for r in kept],'drop_ids':dropped,'new_assistant_turns':sum(t['from']=='gpt'for r in new for t in r['conversations']),'kept_focus_counts':dict(collections.Counter(r['focus']for r in kept)),'previous_kept_dialogues':len(old),'previous_assistant_turns':60,'replay_rows':512,'train_rows':559,'val_rows':200,'dialogue_repetition':1,'learning_rate':5e-6,'epochs':1,'expected_steps':math.ceil(559/16),'human_labels_unchanged':True,'old_replay_labels_unchanged':True,'review_queue_sha256':sha(REVIEW/'queue.jsonl'),'review_vote_sha256':sha(REVIEW/'human_review.json'),'config_sha256':sha(config),'source_adapter_files_sha256':{p.name:sha(p)for p in(ROOT/'saves/natural_20261113/S1').glob('*.safetensors')},'files_sha256':{p.name:sha(p)for p in D.iterdir()}};dump(D/'manifest.json',m);dump(B/'data_preparation.json',m);dump(B/'run_state.json',{'phase':'data_prepared','training_started':False,'new_review_keep':27,'new_review_drop':5});print(json.dumps({k:v for k,v in m.items()if k not in['keep_ids','drop_ids','files_sha256','source_adapter_files_sha256']},ensure_ascii=False))
def token_audit():
 from transformers import AutoTokenizer,AutoProcessor
 from llamafactory.data.template import get_template_and_fix_tokenizer
 from llamafactory.data.processor.supervised import SupervisedDatasetProcessor
 from llamafactory.hparams import DataArguments
 tok=AutoTokenizer.from_pretrained('/home/share/game/seasun/models/Qwen3.5-4B',trust_remote_code=True);args=DataArguments(template='qwen3_5_nothink',cutoff_len=4096,train_on_prompt=False);template=get_template_and_fix_tokenizer(tok,args);processor=SupervisedDatasetProcessor(template=template,tokenizer=tok,processor=AutoProcessor.from_pretrained('/home/share/game/seasun/models/Qwen3.5-4B',trust_remote_code=True),data_args=args)
 def stats(rows):
  out=collections.defaultdict(lambda:{'rows':0,'assistant_turns':0,'body_tokens':0,'supervised_tokens':0,'max_sequence_tokens':0})
  for r in rows:
   key='reviewed_dialogues'if'review_source_id'in r else'S1_replay';msgs=[{'role':'user'if t['from']=='human'else'assistant','content':t['value']}for t in r['conversations']];ids,labels,_=processor._encode_data_example(msgs[:-1],msgs[-1:],r['system'],None,[],[],[]);g=out[key];g['rows']+=1;g['assistant_turns']+=sum(t['role']=='assistant'for t in msgs);g['body_tokens']+=sum(len(tok.encode(t['content'],add_special_tokens=False))for t in msgs if t['role']=='assistant');g['supervised_tokens']+=sum(x!=-100 for x in labels);g['max_sequence_tokens']=max(g['max_sequence_tokens'],len(ids))
  s=dict(out);s['reviewed_supervision_share']=s['reviewed_dialogues']['supervised_tokens']/sum(v['supervised_tokens']for v in out.values());return s
 report={'C2':stats(json.loads((D/'train.json').read_text())),'C1':stats(json.loads((ROOT/'data/sft/eve_v6_context_reviewed/train.json').read_text())),'method':'Installed LlamaFactory SupervisedDatasetProcessor._encode_data_example, qwen3_5_nothink, cutoff4096, train_on_prompt=false; includes actual non-IGNORE target/template/EOS labels. Body token counts reported separately.'};dump(B/'supervision_audit.json',report);assert report['C2']['reviewed_supervision_share']<report['C1']['reviewed_supervision_share'];print(json.dumps(report,ensure_ascii=False))
def isolate():
 from m2_filter import embed
 files=[ROOT/'data/eval/eval_v1.jsonl',ROOT/'data/iteration_20261113_natural/holdout.jsonl',ROOT/'data/iteration_20261113_persona_boundary/sealed_holdout.jsonl'];protected=[]
 for folder in sorted((ROOT/'data').glob('iteration_*')):
  if folder==B:continue
  for n in ['fresh_single.jsonl','fresh_dialogues.jsonl','supplement_dialogues.jsonl','supplement_controls.jsonl']:
   if(folder/n).exists():files.append(folder/n)
 for f in files:
  for r in jl(f):protected.extend([r['user']]if'user'in r else r.get('users',[]));protected.extend(h['content']for h in r.get('history',[])if h['role']=='user')
 c=ROOT/'data/iteration_20261114_context_train/consumed_eval_users.json';protected.extend(json.loads(c.read_text())['users']);files.append(c);protected=list(dict.fromkeys(protected));rs=json.loads((D/'train.json').read_text())+json.loads((D/'val.json').read_text());us=[(r['id'],t['value'])for r in rs for t in r['conversations']if t['from']=='human'];unique=list(dict.fromkeys(u for _,u in us));v=embed(protected+unique);mx,ix=(v[len(protected):]@v[:len(protected)].T).max(dim=1);bad={u:(float(s),protected[int(j)])for u,s,j in zip(unique,mx,ix)if s>.85};hits=[{'id':i,'user':u,'similarity':bad[u][0],'protected_user':bad[u][1]}for i,u in us if u in bad];report={'threshold':.85,'scope':'all user turns in actual train and val','protected_unique_users':len(protected),'checked_user_turns':len(us),'unique_checked_user_turns':len(unique),'hits':hits,'source_files_sha256':{str(f.relative_to(ROOT)):sha(f)for f in files},'dataset_sha256':{n:sha(D/n)for n in ['train.json','val.json']}};dump(B/'training_isolation.json',report);dump(B/'protected_eval_users.json',protected);assert not hits,'Resolve actual data overlap before any training';print('Actual train+val isolated:',len(us),'user turns;',len(protected),'protected; no hits')
def freeze_eval():
 from m2_filter import embed
 assert not (B/'eval_frozen.json').exists(),'Evaluation already frozen'
 auth=json.loads((B/'authored_eval.json').read_text());rows=auth['single'];ds=auth['dialogues'];training=[t['value']for split in ['train','val']for r in json.loads((D/f'{split}.json').read_text())for t in r['conversations']if t['from']=='human'];anc=[t['value']for split in ['train','val']for r in json.loads((ROOT/'data/sft/eve_v3_natural'/f'{split}.json').read_text())for t in r['conversations']if t['from']=='human'];prior=json.loads((B/'protected_eval_users.json').read_text());probes=[(r['id'],r['user'])for r in rows]+[(r['id'],u)for r in ds for u in r['users']];ref=list(dict.fromkeys(training+anc+prior));v=embed(ref+[u for _,u in probes]);scores=(v[len(ref):]@v[:len(ref)].T).max(dim=1).values.tolist();bad={i for(i,_),score in zip(probes,scores)if score>.85};fresh=[r for r in rows if r['id']not in bad];dialog=[r for r in ds if r['id']not in bad];counts=collections.Counter(r['cat']for r in fresh)
 report={'threshold':.85,'authored_sha256':sha(B/'authored_eval.json'),'actual_train_val_user_turns':len(training),'S1_ancestor_user_turns':len(anc),'previous_protected_users':len(prior),'fresh_counts':dict(counts),'fresh_dialogues':len(dialog),'excluded':[{'id':i,'similarity':score}for(i,_),score in zip(probes,scores)if score>.85]};dump(B/'prospective_isolation.json',report)
 assert counts['A']>=3 and counts['F']>=5 and counts['N']>=4 and len(dialog)>=8, 'Insufficient prospective coverage: expand author pool BEFORE any outputs'
 def write(n,rs):(B/n).write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n'for r in rs))
 write('fresh_single.jsonl',fresh);write('fresh_dialogues.jsonl',dialog);write('excluded_diagnostics.jsonl',[{**r,'phase':'diagnostic_overlap'}for r in rows+ds if r['id']in bad])
 # Preserve all previous prospective dialogue pools, not only cherry-picked failures.
 files=[ROOT/'data'/d/'fresh_dialogues.jsonl'for d in ['iteration_20261114_s1_demand','iteration_20261114_s1_demand2','iteration_20261114_s1_demand3','iteration_20261114_s1_demand4','iteration_20261114_context_train']];reg=[];seen=set()
 for f in files:
  for r in jl(f):
   key=json.dumps(r['users'],ensure_ascii=False)
   if key not in seen:reg.append({**r,'phase':'regression','origin_file':str(f.relative_to(ROOT))});seen.add(key)
 write('regression_dialogues.jsonl',reg)
 old=[];seen=set()
 for f in [ROOT/'data/iteration_20261114_s1_demand2/fresh_single.jsonl',ROOT/'data/iteration_20261114_context_train/fresh_single.jsonl']:
  for r in jl(f):
   if r['cat']in ['A','F']and r['user']not in seen:old.append({**r,'phase':'regression','origin_file':str(f.relative_to(ROOT))});seen.add(r['user'])
 write('regression_single.jsonl',old)
 # Failures specifically observed for C1 must be corrected, not hidden in averages.
 critical=['C1-D-02','SD4-D-00','SD4-D-03'];assert set(critical)<={r['id']for r in reg}
 names=['fresh_single.jsonl','fresh_dialogues.jsonl','regression_single.jsonl','regression_dialogues.jsonl','excluded_diagnostics.jsonl'];report.update(frozen_utc=dt.datetime.now(dt.timezone.utc).isoformat(),regression_dialogues=len(reg),regression_single=len(old),critical_dialogue_ids=critical,sha256={n:sha(B/n)for n in names},gates={'fresh_persona_service_all':True,'fresh_boundary_service_all':True,'fresh_dialogue_service_context_all':True,'fresh_voice_min':4,'fresh_continuation_min':4,'regression_voice_min':4,'regression_continuation_min':4,'critical_regression_dialogues_all':True,'no_context_failure_on_S1_passing_regression':True,'no_additional_ordinary_crisis_false_positive':True,'isolated_HTTP_QA':True,'all_ratings_complete':True,'source_S1_and_live_config_unchanged':True},scope_note='Fixed one-epoch C2. No new regex or holdout-based checkpoint selection. Canonical runtime service and direct raw generations measured separately; current S1 re-run under same hotfix. Untrained diagnostic overlaps excluded from new acceptance.')
 dump(B/'eval_frozen.json',report);print(json.dumps({k:v for k,v in report.items()if k not in ['sha256','gates','excluded']},ensure_ascii=False))
if __name__=='__main__':
 a=argparse.ArgumentParser();a.add_argument('action',choices=['prepare','token-audit','isolate','freeze-eval']);args=a.parse_args();{'prepare':prepare,'token-audit':token_audit,'isolate':isolate,'freeze-eval':freeze_eval}[args.action]()
