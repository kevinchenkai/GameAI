"""Read back review-fix deployment and preserve server-local SQLite backups."""
import datetime as dt,hashlib,json,sqlite3,subprocess,re
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[1];B=ROOT/'data/ops/code_review_20261114'
def counts(path):
 with sqlite3.connect(f'file:{path}?mode=ro',uri=True)as db:
  assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
  names=[r[0]for r in db.execute('SELECT name FROM sqlite_master WHERE type=? AND name NOT LIKE ?',('table','sqlite_%'))]
  return {name:db.execute('SELECT COUNT(*) FROM "'+name.replace('"','""')+'"').fetchone()[0]for name in names}
def main():
 # The original main DB backup succeeded before the old shell check failed.
 old=B/'before/eve.sqlite';assert old.exists();before=counts(old);after=counts(ROOT/'data/eve.sqlite');assert before==after,'Main history changed; investigate without overwriting it'
 (B/'after').mkdir(exist_ok=True)
 for name in ['eve.sqlite','blind_compare.sqlite']:
  src=sqlite3.connect(f'file:{ROOT}/data/{name}?mode=ro',uri=True);dst=sqlite3.connect(B/'after'/name);src.backup(dst);dst.close();src.close()
 with sqlite3.connect(f'file:{ROOT}/data/eve.sqlite?mode=ro',uri=True)as db:assert 'rule_id'in{r[1]for r in db.execute('PRAGMA table_info(messages)')}
 sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();old_checks=json.loads((ROOT/'data/iteration_20261114_context_repair/review_qa.json').read_text())['production_sha256'];protected={}
 for name,expected in old_checks.items():
  path=Path(name);protected[str(path.relative_to(ROOT))]=sha(path)==expected
 assert all(protected.values()),'Old votes/config differ; investigate, never restore over user changes'
 rounddir=ROOT/'data/review_rounds/s1-repair-20261114';assert sha(rounddir/'queue.jsonl')==json.loads((rounddir/'manifest.json').read_text())['queue_sha256']
 client=httpx.Client(timeout=15);health=client.get('http://127.0.0.1:8188/healthz');health.raise_for_status();h=health.json();assert h['ok']and not h['context_verifier']['required']
 for path in ['/','/compare','/review?round=s1-repair-20261114']:assert client.get('http://127.0.0.1:8188'+path).status_code==200
 status=client.get('http://127.0.0.1:8188/api/status').json();assert not status['need_login']
 public={}
 for path in ['/api/history','/api/review/items?round_id=s1-repair-20261114','/api/compare/status']:
  with client.stream('GET','http://127.0.0.1:8188'+path)as response:public[path]=response.status_code
 assert all(x==200 for x in public.values())
 ports=subprocess.check_output(['ss','-ltnp','( sport = :8188 )'],text=True);pid=re.search(r'pid=(\d+)',ports).group(1);env=Path(f'/proc/{pid}/environ').read_bytes().split(b'\0');assert not any(x.startswith(b'EVE_PASSCODE=')and len(x)>len(b'EVE_PASSCODE=')for x in env)
 source=['web/app.py','web/compare.py','web/reply_runtime.py','web/reply_urgent.py','web/reply_guard_demand4.py','scripts/m2_filter.py']
 out={'verified_utc':dt.datetime.now(dt.timezone.utc).isoformat(),'status':'deployed_verified','main_rows_before_and_after':after,'main_pre_migration_backup_verified':True,'blind_backup_timing':'after restart, no production chat/review/vote writes made by QA or deployment','protected_old_votes_and_trial_hashes_match':protected,'new_review_queue_hash_matches':True,'health':h,'passcode_enabled':False,'access_choice':'User explicitly requested unchanged public access, no passcode or tunnel','public_api_status_codes_only_no_chat_response_body_read':public,'shared_generation_code_sha256':{p:sha(ROOT/p)for p in source},'no_training_or_new_blind_trial':True};(B/'deployment_verification.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print(json.dumps({k:out[k]for k in ['status','main_rows_before_and_after','protected_old_votes_and_trial_hashes_match','passcode_enabled','no_training_or_new_blind_trial']},ensure_ascii=False))
if __name__=='__main__':main()
