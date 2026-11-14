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
 def test_case_specific_edits_are_disabled_even_when_both_people_have_art(self):
  draft='我觉得你把它收进文件夹挺好的，我把我的画也放进文件夹啦'
  self.assertEqual(D.grounded_claim_edit('我把水彩画收进文件夹了',[],draft),draft)
  draft='我就把它放进文件夹。'
  self.assertEqual(D.grounded_claim_edit('画晾干了再放进文件夹',[],draft),draft)

if __name__=='__main__':unittest.main()
