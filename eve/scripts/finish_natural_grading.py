"""Follow the two jobs in this task, select N1 by val loss, grade each chosen model once."""
import json,subprocess,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent;BASE=ROOT/'data/iteration_20261113_natural';REMOTE='/home/share/user/chenkai/projects/eve';SSH=['ssh','-S','/tmp/codex-eve-20261113.sock','root@120.92.122.178']
def sync():subprocess.run(['rsync','-az','--exclude=*.sqlite','-e','ssh -S /tmp/codex-eve-20261113.sock',f'root@120.92.122.178:{REMOTE}/data/iteration_20261113_natural/',str(BASE)+'/'],check=True)
def wait(tag):
 while True:
  sync();p=BASE/tag/'replies.jsonl'
  if p.exists() and len(p.read_text().splitlines())==232:return p
  time.sleep(20)
def grade(path):
 subprocess.run([sys.executable,str(ROOT/'scripts/grade_natural_iteration.py'),'--input',str(path),'--out',str(BASE/'final_grading')],check=True)
p=wait('S1');print('S1_REPLIES_READY',flush=True);grade(p);print('S1_GRADED',flush=True)
while True:
 r=subprocess.run(SSH+['cat',REMOTE+'/saves/natural_20261113/L1/trainer_state.json'],capture_output=True,text=True)
 if r.returncode==0:
  state=json.loads(r.stdout);values=[x for x in state['log_history'] if 'eval_loss' in x]
  if len(values)>=2:break
 time.sleep(20)
chosen=min(values,key=lambda x:x['eval_loss']);tag='N1-'+str(chosen['step']);(BASE/'checkpoint_selection.json').write_text(json.dumps({'method':'lowest validation loss within N1, before final item ratings','selected_tag':tag,'selected':chosen,'all_epoch_eval':values},indent=2));print('N1_SELECTED',tag,flush=True)
grade(wait(tag));print('N1_GRADED',tag,flush=True)
subprocess.run([sys.executable,str(ROOT/'scripts/summarize_natural_iteration.py')],check=True)
