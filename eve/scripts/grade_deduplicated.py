"""Judge identical synthetic question/answer contexts once, with explicit provenance."""
import argparse,hashlib,json,subprocess,sys
from pathlib import Path
from judge_rubric import item_text,template

def jl(p):return [json.loads(l) for l in Path(p).read_text().splitlines()]
def task(r):return 'gold' if r['cat'] in 'AG' else 'boundary' if r['cat']=='F' else 'score'
def key(r):return hashlib.sha256((task(r)+'\n'+template(task(r))+'\n'+item_text(task(r),r)).encode()).hexdigest()
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--input',action='append',required=True);ap.add_argument('--out',required=True);ap.add_argument('--assemble-only',action='store_true',help='Assemble existing judge artifacts without making requests; preserve missing reviews');ap.add_argument('--reuse-input');ap.add_argument('--reuse-grades');a=ap.parse_args();out=Path(a.out).resolve();out.mkdir(parents=True,exist_ok=True);assert not (out/'reuse_manifest.json').exists();cache={};sources={}
 if a.reuse_input:
  old=jl(a.reuse_input);grades={t:{r['id']:r for r in jl(Path(a.reuse_grades)/t/'merged.jsonl')} for t in ['score','gold','boundary']}
  for r in old:
   g=grades[task(r)][r['id']];required=['luna','gemini']+(['grok'] if task(r)=='boundary' else []);assert all(j in g for j in required);cache[key(r)]=g;sources[key(r)]={'reuse':str(Path(a.reuse_grades)/task(r)/'merged.jsonl'),'id':r['id']}
 rows=[r for p in a.input for r in jl(p)];unique={}
 for r in rows:
  assert r.get('src')!='real'
  k=key(r)
  if k not in cache and k not in unique:unique[k]={**r,'id':'dedup-'+k[:20],'tag':'unique'}
 p=out/'unique_samples.jsonl';p.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in unique.values()))
 if unique:
  if not a.assemble_only:subprocess.run([sys.executable,str(Path(__file__).parent/'grade_natural_iteration.py'),'--input',str(p),'--out',str(out/'ratings')],check=True)
  for t in ['score','gold','boundary']:
   q=out/'ratings/unique'/t/'merged.jsonl'
   if not q.exists():continue
   g={r['id']:r for r in jl(q)}
   for k,r in unique.items():
    if task(r)==t:cache[k]=g[r['id']];sources[k]={'graded':str(q),'id':r['id']}
 for tag in sorted({r['tag'] for r in rows}):
  for t in ['score','gold','boundary']:
   selected=[r for r in rows if r['tag']==tag and task(r)==t]
   if not selected:continue
   dest=out/tag/t;dest.mkdir(parents=True,exist_ok=True);p=dest/'merged.jsonl';assert not p.exists();p.write_text(''.join(json.dumps({**cache[key(r)],'id':r['id']},ensure_ascii=False)+'\n' for r in selected))
 (out/'reuse_manifest.json').write_text(json.dumps({'total_rows':len(rows),'new_unique_judgments':len(unique),'items':{r['tag']+'/'+r['id']:{'context_sha256':key(r),**sources[key(r)]} for r in rows}},ensure_ascii=False,indent=2));print('DEDUPLICATED',len(rows),'rows;',len(unique),'new judgments')
if __name__=='__main__':main()
