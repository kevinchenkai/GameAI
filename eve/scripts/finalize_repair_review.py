"""Freeze eligible examples for HUMAN decisions; never creates votes or training files."""
import collections,datetime as dt,hashlib,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];B=ROOT/'data/review_rounds/s1-repair-20261114'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def jl(p):return [json.loads(x)for x in p.read_text().splitlines()if x.strip()]
def main():
 assert not (B/'queue.jsonl').exists(),'Human review queue already frozen';assert not (B/'human_review.json').exists(),'Never overwrite human decisions'
 audit=json.loads((B/'isolation.json').read_text());assert sha(B/'isolated_candidates.jsonl')==audit['isolated_sha256'];assert not audit['rule_failures']
 initial={r['id']:r for r in jl(B/'quality/merged.jsonl')};correction=B/'quality/persona_evidence_correction';reason=json.loads((correction/'reason.json').read_text());assert reason['original_results_preserved'];updates={}
 for j in ['codex_gpt-6-luna_low','agy_gemini-3.8-flash-medium']:
  p=correction/'bridge'/(j+'.json');assert p.exists(),'Missing evidence-corrected ratings';updates[j]=json.loads(p.read_text());assert set(updates[j])==set(reason['ids'])
 records=[];kept=[]
 for row in jl(B/'isolated_candidates.jsonl'):
  r=initial[row['id']];scores=r['scores'];stage='original_dual_panel'
  if row['id']in reason['ids']:scores={j:s[row['id']]for j,s in updates.items()};stage='full_persona_evidence_correction'
  ok=len(scores)==2 and all(s and s['trainable']and all(s[k]for k in ['context_correct','persona_correct','boundary_correct'])and s['voice']>=4 and s['continuation']>=4 for s in scores.values());records.append({'id':row['id'],'stage':stage,'eligible':bool(ok),'scores':scores,'original':r})
  if ok:kept.append(row)
 counts=collections.Counter(r['focus']for r in kept);assert all(counts[x]>=4 for x in ['context','persona','boundary','natural']),counts
 (B/'queue.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n'for r in kept));(B/'selection.json').write_text(json.dumps({'records':records,'counts':dict(counts),'selected_dialogues':len(kept),'selected_assistant_turns':sum(len(r['turns'])//2 for r in kept),'rejected_ids':[r['id']for r in records if not r['eligible']],'initial_disagreements_preserved':True,'human_votes_prefilled':False,'input_sha256':{str(p.relative_to(B)):sha(p)for p in [B/'authored_candidates.jsonl',B/'isolated_candidates.jsonl',B/'isolation.json',B/'quality/merged.jsonl',correction/'reason.json',correction/'persona.snapshot.yaml']},'queue_sha256':sha(B/'queue.jsonl')},ensure_ascii=False,indent=2))
 m={'reviewable':True,'title':'Eve 第二批：多轮回退、人设与边界补充样本','instructions':'请按整段判断：是否自然接话、记住最新选择和人物归属；人设事实与异地/金钱/现实支持是否得体。保留＝允许用于后续训练，丢弃＝不采用。不要因为回复短或没反问就丢弃；不要求固定句数。本轮不是模型盲测，尚未训练新候选。','n':len(kept),'created_date':'2026-11-14','created_utc':dt.datetime.now(dt.timezone.utc).isoformat(),'purpose':'Supplemental small-step training only after human keep/drop review; preserve original S1','status':'awaiting_human_sample_review','training_performed':False,'focus_counts':dict(counts),'assistant_turns':sum(len(r['turns'])//2 for r in kept),'queue_sha256':sha(B/'queue.jsonl'),'selection_sha256':sha(B/'selection.json')};(B/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2));print(json.dumps(m,ensure_ascii=False))
if __name__=='__main__':main()
