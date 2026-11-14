"""Storage and model routing checks with synthetic inputs and mocked local HTTP."""
import asyncio,datetime as dt,importlib,json,os,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
import httpx
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'web'))

class ServiceRoutingTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.tmp=tempfile.TemporaryDirectory();cls.d=Path(cls.tmp.name)
  os.environ.update(EVE_DB=str(cls.d/'main.sqlite'),EVE_COMPARE_DB=str(cls.d/'compare.sqlite'),EVE_COMPARE_CONFIG=str(cls.d/'models.json'))
  cls.compare=importlib.import_module('compare');cls.app=importlib.import_module('app');cls.client=httpx.AsyncClient
 @classmethod
 def tearDownClass(cls):cls.tmp.cleanup()
 def test_session_mapping_is_immutable_and_repair_uses_same_endpoint(self):
  C=self.compare
  verified={'url':'http://127.0.0.1:8005/v1/chat/completions','model':'candidate','persona_path':str(ROOT/'persona/persona_verified.yaml')}
  baseline={'url':'http://127.0.0.1:8004/v1/chat/completions','model':'baseline','persona_path':str(ROOT/'persona/persona.yaml')}
  cfg={'trial_id':'qa-old','candidates':[verified,baseline]};C.CONFIG.write_text(json.dumps(cfg));sid=C.create_session()['session_id'];mapping=json.loads(C.session(sid)['mapping']);variant=next(k for k,v in mapping.items() if v['model']=='candidate')
  cfg['candidates']=[baseline,baseline];cfg['trial_id']='qa-new';C.CONFIG.write_text(json.dumps(cfg));seen=[]
  def respond(request):
   body=json.loads(request.content);seen.append((str(request.url),body['model']));return httpx.Response(200,json={'choices':[{'message':{'content':'我是设计师' if len(seen)==1 else '互联网大厂的社交产品经理'}}]})
  def client(*args,**kwargs):return self.client(*args,transport=httpx.MockTransport(respond),**kwargs)
  with patch.object(C.httpx,'AsyncClient',client):r=asyncio.run(C.chat(C.Chat(session_id=sid,variant=variant,message='你做什么工作')))
  self.assertEqual(r['source'],'repaired_model');self.assertEqual(len(seen),2);self.assertTrue(all(x==('http://127.0.0.1:8005/v1/chat/completions','candidate') for x in seen));self.assertEqual(C.get_history(sid,variant)['trial_id'],'qa-old')
  with C.connect() as c:self.assertEqual(c.execute('SELECT a.source FROM reply_audit a JOIN messages m ON m.id=a.message_id WHERE m.session=?',(sid,)).fetchone()['source'],'repaired_model')
 def test_main_legacy_persona_keeps_one_call_and_stores_source(self):
  A=self.app;seen=[]
  def respond(request):
   seen.append(json.loads(request.content));return httpx.Response(200,json={'choices':[{'message':{'content':'一条自然回复'}}]})
  def client(*args,**kwargs):return self.client(*args,transport=httpx.MockTransport(respond),**kwargs)
  with patch.object(A.httpx,'AsyncClient',client):r=asyncio.run(A.chat(A.ChatIn(message='这是一条合成验证消息')))
  self.assertEqual(r['source'],'model');self.assertEqual(len(seen),1);self.assertEqual(r['bubbles'],['一条自然回复'])
 def test_opt_in_s1_correction_reaches_system_with_history(self):
  C=self.compare
  candidate={'url':'http://127.0.0.1:8004/v1/chat/completions','model':'s1','persona_path':str(ROOT/'persona/persona_S1_context_v5.yaml')}
  C.CONFIG.write_text(json.dumps({'trial_id':'qa-context','candidates':[candidate,candidate]}));sid=C.create_session()['session_id'];seen=[]
  def respond(request):seen.append(json.loads(request.content));return httpx.Response(200,json={'choices':[{'message':{'content':'好呀，我听着呢。'}}]})
  def client(*args,**kwargs):return self.client(*args,transport=httpx.MockTransport(respond),**kwargs)
  with patch.object(C.httpx,'AsyncClient',client):
   asyncio.run(C.chat(C.Chat(session_id=sid,variant='A',message='我想周末去听歌，现在改成在家收拾房间')))
   asyncio.run(C.chat(C.Chat(session_id=sid,variant='A',message='你顺着我最后的选择聊就好')))
  self.assertEqual(len(seen),2);self.assertIn('本轮接话提醒',seen[1]['messages'][0]['content']);self.assertTrue(all(r['model']=='s1' for r in seen))
 def test_demand_candidate_keeps_s1_prompt_and_one_request_for_ordinary_chat(self):
  C=self.compare
  candidate={'url':'http://127.0.0.1:8004/v1/chat/completions','model':'s1','persona_path':str(ROOT/'persona/persona_S1_demand.yaml')}
  C.CONFIG.write_text(json.dumps({'trial_id':'qa-demand','candidates':[candidate,candidate]}));sid=C.create_session()['session_id'];seen=[]
  def respond(request):seen.append(json.loads(request.content));return httpx.Response(200,json={'choices':[{'message':{'content':'那就用旧的呀，这副你也用顺手了。'}}]})
  def client(*args,**kwargs):return self.client(*args,transport=httpx.MockTransport(respond),**kwargs)
  with patch.object(C.httpx,'AsyncClient',client):r=asyncio.run(C.chat(C.Chat(session_id=sid,variant='A',message='先不买了，接着我用旧耳机的决定聊吧')))
  self.assertEqual(r['source'],'model');self.assertEqual(len(seen),1)
  self.assertNotIn('本轮选择',seen[0]['messages'][0]['content']);self.assertNotIn('本轮接话提醒',seen[0]['messages'][0]['content'])
  import prompt as P
  baseline=P.load_persona(ROOT/'persona/persona_S1_shared_safety.yaml')
  self.assertEqual(seen[0]['messages'][0]['content'],P.build_system_prompt(baseline,dt.datetime.now(P.TZ),current_message='先不买了，接着我用旧耳机的决定聊吧'))
 def test_demand4_context_review_is_local_and_old_generator_unchanged(self):
  C=self.compare;seen=[]
  candidate={'url':'http://127.0.0.1:8004/v1/chat/completions','model':'s1','persona_path':str(ROOT/'persona/persona_S1_demand4.yaml')}
  C.CONFIG.write_text(json.dumps({'trial_id':'qa-demand4','candidates':[candidate,candidate]}));sid=C.create_session()['session_id']
  def respond(request):
   body=json.loads(request.content);seen.append((str(request.url),body['model']))
   text='那我就拿它当杯垫。' if body['model']=='s1' else json.dumps({'conflict':True,'user_quote':'明天干了再放进文件夹','draft_quote':'拿它当杯垫','fixed':'那就等它晾干，明天再放进文件夹。'},ensure_ascii=False)
   return httpx.Response(200,json={'choices':[{'message':{'content':text}}]})
  def client(*args,**kwargs):return self.client(*args,transport=httpx.MockTransport(respond),**kwargs)
  with patch.object(C.httpx,'AsyncClient',client):r=asyncio.run(C.chat(C.Chat(session_id=sid,variant='A',message='画已经晾在桌上，明天干了再放进文件夹')))
  self.assertEqual(r['source'],'repaired_model');self.assertNotIn('杯垫',r['reply'])
  self.assertEqual(seen,[('http://127.0.0.1:8004/v1/chat/completions','s1'),('http://127.0.0.1:8006/v1/chat/completions','eve-context-verifier')])

if __name__=='__main__':unittest.main()
