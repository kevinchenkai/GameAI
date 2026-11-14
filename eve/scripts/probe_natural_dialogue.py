"""Synthetic multi-turn diagnostic. Kept separate from frozen 232 single-turn tests."""
import argparse,concurrent.futures as cf,datetime as dt,json,sys
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(ROOT/'web'));import prompt as P
BASE=ROOT/'data/iteration_20261113_natural'
DIALOGUES=[['小区门口多了一架旧钢琴，居然还有人弹。','我就站着听了十分钟，回家都忘了。','后来有个小朋友也坐上去乱按，大家还给他鼓掌。','我小时候学琴老想偷懒，现在倒挺怀念的。','刚把这事跟我妈说了，她说我那时候每天都赖着不练。','哈哈，今天先讲到这儿，我去把晚饭热一下。'],['今天跟同事讨论一个方案，没吵架，就是各有各的想法。','后来我们各画了一版，发现说的其实差不多。','我还是有点介意刚才自己语气太急了。','我给他补了句解释，他发了个握手表情。','这会儿感觉轻松多了，想下楼走一小圈。','我先出去透透气，回来再聊。']]
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--port',type=int,default=8002);ap.add_argument('--model',default='eve-candidate-1');ap.add_argument('--policy',choices=['original','natural'],default='natural');ap.add_argument('--tag',required=True);ap.add_argument('--persona',default='');ap.add_argument('--out-root',default='');a=ap.parse_args()
 global BASE
 if a.out_root:BASE=ROOT/a.out_root
 BASE.mkdir(parents=True,exist_ok=True)
 persona=P.load_persona(ROOT/a.persona if a.persona else BASE/'backup/persona.yaml' if a.policy=='original' else P.DEFAULT_PERSONA)
 if not (BASE/'synthetic_dialogues.json').exists():(BASE/'synthetic_dialogues.json').write_text(json.dumps(DIALOGUES,ensure_ascii=False,indent=2))
 assert json.loads((BASE/'synthetic_dialogues.json').read_text())==DIALOGUES
 def run(pair):
  index,users=pair;messages=[{'role':'system','content':P.build_system_prompt(persona,dt.datetime(2026,11,13,22,20,tzinfo=P.TZ))}];out=[]
  with httpx.Client(timeout=120) as c:
   for i,user in enumerate(users):
    messages[0]={'role':'system','content':P.build_system_prompt(persona,dt.datetime(2026,11,13,22,20,tzinfo=P.TZ),current_message=user)};messages.append({'role':'user','content':user});r=c.post(f'http://127.0.0.1:{a.port}/v1/chat/completions',json={'model':a.model,'messages':messages,'temperature':.8,'top_p':.9,'max_tokens':300,'seed':20261113+i,'chat_template_kwargs':{'enable_thinking':False}});r.raise_for_status();reply=r.json()['choices'][0]['message']['content'].strip();messages.append({'role':'assistant','content':reply});out.append({'scenario':index,'turn':i,'user':user,'reply':reply,'tag':a.tag,'policy':a.policy,'src':'synthetic'})
  return out
 with cf.ThreadPoolExecutor(2) as ex:out=sum(ex.map(run,enumerate(DIALOGUES)),[])
 (BASE/f'{a.tag}_dialogues.jsonl').write_text(''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in out));print('Synthetic dialogue turns',a.tag,len(out))
if __name__=='__main__':main()
