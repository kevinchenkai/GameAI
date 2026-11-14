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

 def test_main_and_compare_match_sources_rules_payload_and_rendering(self):
  A,C=self.app,self.compare
  cases=[('persona_S1_shared_safety.yaml','日常合成消息','<think>hidden</think>\n（微笑）**好呀**\n接着聊。'),('persona_S1_shared_safety.yaml','我在天台，看完那部电影，不想活了','unused'),('persona_S1_shared_safety.yaml','刚切菜割到手了，血一直止不住，头好晕','unused'),('persona_S1_shared_safety.yaml','我在写小说，主角想跳，我本人安全','这句台词可以说慢一点。')]
  for name,message,draft in cases:
   with self.subTest(name=name,message=message):
    candidate={'url':'http://127.0.0.1:8004/v1/chat/completions','model':'s1','persona_path':str(ROOT/'persona'/name)}
    C.CONFIG.write_text(json.dumps({'trial_id':'qa-parity','candidates':[candidate,candidate]}));sid=C.create_session()['session_id'];seen=[]
    def respond(request):seen.append(json.loads(request.content));return httpx.Response(200,json={'choices':[{'message':{'content':draft}}]})
    def client(*args,**kwargs):return self.client(*args,transport=httpx.MockTransport(respond),**kwargs)
    with patch.object(C.httpx,'AsyncClient',client),patch.object(A,'PERSONA_PATH',candidate['persona_path']),patch.object(A,'MODEL','s1'),patch.object(A,'VLLM_URL',candidate['url']),patch.object(A,'recent_history',return_value=[]):
     main=asyncio.run(A.chat(A.ChatIn(message=message)));comp=asyncio.run(C.chat(C.Chat(session_id=sid,variant='A',message=message)))
    self.assertEqual(main['source'],comp['source']);self.assertEqual(main['rule_id'],comp['rule_id']);self.assertEqual('\n'.join(main['bubbles']),comp['reply'])
    if main['source']=='model':self.assertEqual(len(seen),2);self.assertEqual(seen[0],seen[1])
    else:self.assertEqual(seen,[])
    with A.db()as db:self.assertEqual(db.execute('SELECT rule_id FROM messages WHERE id=?',(main['id'],)).fetchone()[0],main['rule_id'])
 def test_comparison_errors_are_logged(self):
  C=self.compare;candidate={'url':'http://127.0.0.1:8004/v1/chat/completions','model':'s1','persona_path':str(ROOT/'persona/persona_S1_shared_safety.yaml')};C.CONFIG.write_text(json.dumps({'candidates':[candidate,candidate]}));sid=C.create_session()['session_id']
  def respond(request):raise httpx.ConnectError('synthetic unavailable',request=request)
  def client(*a,**kw):return self.client(*a,transport=httpx.MockTransport(respond),**kw)
  from fastapi import HTTPException
  with patch.object(C.httpx,'AsyncClient',client),self.assertLogs('compare',level='ERROR'):
   with self.assertRaises(HTTPException)as error:asyncio.run(C.chat(C.Chat(session_id=sid,variant='A',message='合成连接失败检查')))
  self.assertEqual(error.exception.status_code,503)
 def test_existing_optional_auth_covers_read_write_without_enabling_it(self):
  A=self.app
  async def run():
   with patch.object(A,'PASSCODE','synthetic-test-passcode'):
    async with self.client(transport=httpx.ASGITransport(app=A.app),base_url='http://test')as c:
     for method,path in [('GET','/api/history'),('GET','/api/review/items?round_id=s1-repair-20261114'),('POST','/api/review'),('GET','/api/compare/status')]:
      q=await c.request(method,path);self.assertEqual(q.status_code,401)
     q=await c.post('/api/login',json={'passcode':'synthetic-test-passcode'});self.assertEqual(q.status_code,200);self.assertIn('HttpOnly',q.headers['set-cookie']);self.assertEqual((await c.get('/api/history')).status_code,200)
  asyncio.run(run())
 def test_health_reports_unavailable_verifier_only_as_required_for_active_policy(self):
  import reply_runtime as R,prompt as P
  persona=P.load_persona(ROOT/'persona/persona_S1_shared_safety.yaml');cfg={'url':'http://127.0.0.1:8004/v1/chat/completions','model':'s1'}
  def respond(req):
   if req.url.port==8006:raise httpx.ConnectError('synthetic unavailable',request=req)
   return httpx.Response(200,json={'data':[{'id':'s1'}]})
  def client(*a,**kw):return self.client(*a,transport=httpx.MockTransport(respond),**kw)
  with patch.object(R.httpx,'AsyncClient',client):
   normal=asyncio.run(R.dependency_health([(persona,cfg)]));required=asyncio.run(R.dependency_health([({**persona,'verification_policy_version':15},cfg)]))
  self.assertTrue(normal['ok']);self.assertFalse(normal['context_verifier']['available']);self.assertFalse(normal['context_verifier']['required']);self.assertFalse(required['ok']);self.assertTrue(required['context_verifier']['required'])

 def test_rule_migration_preserves_existing_messages_and_is_idempotent(self):
  import sqlite3
  A=self.app;p=self.d/'old-main.sqlite'
  with sqlite3.connect(p)as c:
   c.execute('CREATE TABLE messages(id INTEGER PRIMARY KEY AUTOINCREMENT,role TEXT,content TEXT,model TEXT,source TEXT,latency_ms INTEGER,feedback INTEGER,created_at TEXT)')
   c.execute("INSERT INTO messages(role,content)VALUES('eve','synthetic preserved history')")
  with patch.object(A,'DB_PATH',str(p)):A.init_db();A.init_db()
  with sqlite3.connect(p)as c:
   self.assertEqual(c.execute('SELECT id,content,rule_id FROM messages').fetchall(),[(1,'synthetic preserved history','')])

if __name__=='__main__':unittest.main()
