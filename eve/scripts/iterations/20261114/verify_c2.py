"""Independent adopted-label, immutable-source and live-service checks."""
import datetime as dt,hashlib,json
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[3];B=ROOT/'data/iteration_20261114_context_c2';D=ROOT/'data/sft/eve_v7_context_reviewed'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 m=json.loads((D/'manifest.json').read_text());lock=json.loads((B/'candidate_frozen.json').read_text());train=json.loads((D/'train.json').read_text());by={r['id']:r for r in train};source=ROOT/'data/sft/eve_v3_short_adapt';old=json.loads((ROOT/'data/sft/eve_v6_context_reviewed/approved_unique.json').read_text());new={r['id']:r for r in map(json.loads,(ROOT/'data/review_rounds/s1-repair-20261114/queue.jsonl').read_text().splitlines())}
 for r in json.loads((source/'train.json').read_text())+old:assert by[r['id']]==r,'Replay or previous approved labels changed'
 adopted=[r for r in train if r.get('review_source_id','').startswith('S1R2-')];assert {r['review_source_id']for r in adopted}==set(m['keep_ids']);assert not set(m['drop_ids'])&{r.get('review_source_id')for r in train}
 for r in adopted:assert r['conversations']==[{'from':'human'if t['role']=='user'else'gpt','value':t['text']}for t in new[r['review_source_id']]['turns']]
 for f,h in m['files_sha256'].items():assert sha(D/f)==h
 assert sha(source/'val.json')==sha(D/'val.json')
 for f,h in lock['source_S1_adapter_sha256'].items():assert sha(ROOT/'saves/natural_20261113/S1'/f)==h
 for f,h in lock['code_sha256'].items():assert sha(ROOT/f)==h
 assert sha(ROOT/'scripts/iterations/20261114/evaluate_c2.py')==lock['script_sha256']
 assert sha(ROOT/'data/bline_20261113/blind_models.json')==lock['production_trial_sha256']
 assert sha(ROOT/'data/review_rounds/s1-repair-20261114/human_review.json')==m['review_vote_sha256']
 health=httpx.get('http://127.0.0.1:8188/healthz',timeout=15);health.raise_for_status();assert health.json()['ok'];status=httpx.get('http://127.0.0.1:8188/api/status',timeout=15).json();assert status['model']=='qwen35-4b'and not status['need_login']
 out={'verified_utc':dt.datetime.now(dt.timezone.utc).isoformat(),'adopted_labels_exactly_match_human_review':True,'drop_ids_absent':True,'S1_replay_and_previous_approved_rows_unchanged':True,'all_frozen_dataset_files_hash_match':True,'source_S1_unchanged':True,'canonical_web_code_unchanged_during_evaluation':True,'live_trial_unchanged':True,'main_B0_and_access_mode_unchanged':True,'human_votes_still_match_training_snapshot':True,'real_chat_DB_reads':False,'production_chat_or_review_vote_writes':False,'health':health.json()};(B/'live_integrity.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Adopted labels, frozen hashes, original S1, live config and access mode verified')
if __name__=='__main__':main()
