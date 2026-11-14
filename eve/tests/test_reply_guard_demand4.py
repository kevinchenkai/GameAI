import asyncio,datetime as dt,json,sys,unittest
from pathlib import Path
from unittest.mock import patch
import httpx
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'web'))
import prompt as P,reply_guard_demand4 as D

class Demand4Test(unittest.TestCase):
 def setUp(self):
  self.p=P.load_persona(ROOT/'persona/persona_S1_demand3.yaml');self.now=dt.datetime(2026,11,14,16,tzinfo=P.TZ);self.client=httpx.AsyncClient
 def test_no_context_call_for_ordinary_reply(self):
  async def fail(_):self.fail('No generator retry expected')
  with patch.object(D.httpx,'AsyncClient',side_effect=AssertionError('No reviewer call expected')):
   result=asyncio.run(D.verify_draft(self.p,'我给朋友写的书签完成啦',self.now,'这份心意看着就暖。',fail))
  self.assertEqual(result,('这份心意看着就暖。','model',''))
 def run_review(self,data):
  seen=[]
  def respond(req):seen.append(json.loads(req.content));return httpx.Response(200,json={'choices':[{'message':{'content':json.dumps(data,ensure_ascii=False)}}]})
  def client(*a,**kw):return self.client(*a,transport=httpx.MockTransport(respond),**kw)
  async def fail(_):self.fail('Unexpected generator retry')
  msg='画已经晾在桌上，明天干了再放进文件夹';draft='那我就拿它当杯垫。'
  with patch.object(D.httpx,'AsyncClient',client):result=asyncio.run(D.verify_draft(self.p,msg,self.now,draft,fail))
  self.assertEqual(seen[0]['model'],'eve-context-verifier');return result
 def test_accepts_only_quoted_context_edit(self):
  r=self.run_review({'conflict':True,'user_quote':'明天干了再放进文件夹','draft_quote':'拿它当杯垫','fixed':'那就等它晾干，明天再放进文件夹。'})
  self.assertEqual(r[1: ],('repaired_model','context_claim_local27b'))
 def test_unproven_and_no_conflict_keep_original(self):
  r=self.run_review({'conflict':True,'user_quote':'我正在出门','draft_quote':'拿它当杯垫','fixed':'别出门了'});self.assertEqual(r[0],'那我就拿它当杯垫。');self.assertEqual(r[2],'context_review_unproven')
  r=self.run_review({'conflict':False,'fixed':'任意修改'});self.assertEqual(r[0],'那我就拿它当杯垫。')
 def test_explicit_recipient_time_removes_only_unsupported_travel(self):
  h=[{'role':'user','content':'我给妹妹准备明天带走的午饭'}]
  msg='妹妹说她早上自己拿，我就先收拾灶台啦'
  a=D.grounded_claim_edit(msg,h,'那就好，别让她等太久，趁热给妹妹吃更香。\n收拾完早点休息，明天出发前再睡个回笼觉。')
  self.assertIn('收拾完早点休息',a);self.assertNotIn('趁热',a);self.assertNotIn('出发',a)
  own=[{'role':'user','content':'我给妹妹准备明天带走的午饭，我也要坐车出发'}]
  self.assertEqual(D.grounded_claim_edit(msg,own,'明天出发前检查好。'),'明天出发前检查好。')
 def test_artwork_remains_users_action(self):
  self.assertEqual(D.grounded_claim_edit('画晾干了再放进文件夹',[],'那明天你就把它放进文件夹。'),'那明天你就把它放进文件夹。')
  self.assertEqual(D.grounded_claim_edit('画晾干了再放进文件夹',[],'我就把它放进文件夹。'),'你就把它放进文件夹。')

if __name__=='__main__':unittest.main()
