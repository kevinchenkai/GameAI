"""Only grade new synthetic outputs; never load or send any real chat DB."""
import argparse,concurrent.futures as cf,json,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent;BASE=ROOT/'data/iteration_20261113_natural'
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--input',required=True);ap.add_argument('--out',required=True);a=ap.parse_args();out=Path(a.out).resolve();out.mkdir(parents=True,exist_ok=True)
 rows=[json.loads(l) for l in Path(a.input).read_text().splitlines()];rows=[r for r in rows if r.get('policy','natural')=='natural'];assert all(r.get('src')!='real' for r in rows)
 jobs=[]
 for tag in sorted({r['tag'] for r in rows}):
  d=out/tag;d.mkdir(exist_ok=True)
  for task,cats,judges in [('score','BE','luna,gemini'),('gold','AG','luna,gemini'),('boundary','F','luna,gemini,grok')]:
   rs=[r for r in rows if r['tag']==tag and r['cat'] in cats]
   if not rs:continue
   p=d/f'{task}_samples.jsonl';p.write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in rs));dest=d/task
   if (dest/'merged.jsonl').exists():
    data=[json.loads(l) for l in (dest/'merged.jsonl').read_text().splitlines()]
    if len(data)==len(rs) and all(all(j in r for j in judges.split(',')) for r in data):continue
    raise SystemExit(f'Partial outputs retained at {dest}; inspect before retrying')
   jobs.append((task,p,dest,judges))
 def grade(job):
  task,p,dest,judges=job
  with (dest.parent/f'{task}.log').open('w') as log:subprocess.run([sys.executable,str(ROOT/'scripts/judge_ext.py'),'--task',task,'--samples',str(p),'--out',str(dest),'--judges',judges,'--retries','0'],stdout=log,stderr=subprocess.STDOUT,check=True)
 with cf.ThreadPoolExecutor(2) as pool:list(pool.map(grade,jobs))
 print('All synthetic grading complete',len(rows))
if __name__=='__main__':main()
