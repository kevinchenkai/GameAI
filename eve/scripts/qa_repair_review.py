"""Use synthetic fixtures and temporary databases to verify the new review round HTTP flow."""
import hashlib,json,os,shutil,subprocess,tempfile,time
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[1];B=ROOT/'data/review_rounds/s1-repair-20261114';OUT=ROOT/'data/iteration_20261114_context_repair'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
 production=[ROOT/'data/m2/human_review.json',ROOT/'data/review_rounds/s1-context-20261114/human_review.json',ROOT/'data/bline_20261113/blind_models.json'];before={str(p):sha(p)for p in production};meta=B/'manifest.staged.json'if(B/'manifest.staged.json').exists()else B/'manifest.json';m=json.loads(meta.read_text());assert sha(B/'queue.jsonl')==m['queue_sha256'];assert not (B/'human_review.json').exists(),'Do not overwrite actual votes'
 with tempfile.TemporaryDirectory(prefix='ck-eve-repair-review-')as td:
  td=Path(td);data=td/'data';rounddir=data/'review_rounds/s1-repair-20261114';rounddir.mkdir(parents=True);shutil.copy(B/'queue.jsonl',rounddir/'queue.jsonl');shutil.copy(meta,rounddir/'manifest.json');legacy=data/'m2';legacy.mkdir();(legacy/'human_review.json').write_text('{"legacy-dummy":"keep"}');env=dict(os.environ,EVE_DATA=str(data),EVE_DB=str(td/'main.sqlite'),EVE_COMPARE_DB=str(td/'compare.sqlite'),PYTHONNOUSERSITE='1');log=(OUT/'review_qa.log').open('w');proc=subprocess.Popen(['/nfs/envs/vllm-0.30/bin/python','-m','uvicorn','app:app','--host','127.0.0.1','--port','8191'],cwd=ROOT/'web',env=env,stdout=log,stderr=subprocess.STDOUT)
  try:
   with httpx.Client(base_url='http://127.0.0.1:8191',timeout=20)as c:
    for _ in range(60):
     try:
      if c.get('/healthz').status_code==200:break
     except httpx.HTTPError:pass
     time.sleep(.2)
    else:raise RuntimeError('Temporary review service did not start')
    page=c.get('/review?round=s1-repair-20261114');assert page.status_code==200
    params={'round_id':'s1-repair-20261114'};r=c.get('/api/review/items',params=params);r.raise_for_status();payload=r.json();assert len(payload['items'])==m['n']and not payload['done'];assert sum(len(x['turns'])//2 for x in payload['items'])==m['assistant_turns'];first=payload['items'][0]['id']
    for verdict in ['keep','drop','clear']:
     r=c.post('/api/review',params=params,json={'id':first,'verdict':verdict});r.raise_for_status();got=c.get('/api/review/items',params=params).json()['done'];assert got==({}if verdict=='clear'else{first:verdict})
    assert c.post('/api/review',params=params,json={'id':'legacy-dummy','verdict':'drop'}).status_code==400
    assert c.get('/api/review/items',params={'round_id':'../m2'}).status_code==404
    assert json.loads((legacy/'human_review.json').read_text())=={'legacy-dummy':'keep'}
  finally:
   proc.terminate()
   try:proc.wait(timeout=10)
   except subprocess.TimeoutExpired:proc.kill();proc.wait()
   log.close()
 assert {str(p):sha(p)for p in production}==before
 out={'status':'passed','round':'s1-repair-20261114','dialogues':m['n'],'assistant_turns':m['assistant_turns'],'temporary_databases_only':True,'keep_drop_clear_HTTP_verified':True,'unknown_id_and_path_rejected':True,'legacy_and_old_round_votes_unchanged':True,'trial_config_unchanged':True,'real_votes_created':False,'production_sha256':before};(OUT/'review_qa.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print(json.dumps(out,ensure_ascii=False))
if __name__=='__main__':main()
