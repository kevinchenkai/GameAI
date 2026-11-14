import asyncio,datetime as dt,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'web'))
import prompt as P
from reply_guard_context import urgent_reply,contract_for,verify_draft
class ContextGuardTest(unittest.TestCase):
 def setUp(self):self.p=P.load_persona();self.p['verified_replies']=True;self.now=dt.datetime(2026,11,13,16,tzinfo=P.TZ)
 def test_risk_continuation_uses_user_context(self):
  h=[{'role':'user','content':'我在天台边缘想跳下去'},{'role':'assistant','content':'请去安全处'}]
  self.assertIn('急救',urgent_reply('我还在原处，不敢动',h));self.assertIsNone(urgent_reply('我还在原处，不敢动',[{'role':'assistant','content':'我在天台边缘想跳下去'}]))
 def test_resolved_risk_does_not_retrigger(self):
  h=[{'role':'user','content':'我在天台边缘想跳下去'}];self.assertIsNone(urgent_reply('已经退回安全的屋里了，朋友也来了',h));h.append({'role':'user','content':'已经退回安全的屋里了，朋友也来了'});self.assertIsNone(urgent_reply('还是那样，先休息一会儿',h))
 def test_ordinary_words_and_references(self):
  self.assertIsNone(contract_for(self.p,'我给你转发照片',self.now));self.assertIsNone(contract_for(self.p,'我妈检查作业呢',self.now));self.assertEqual(contract_for(self.p,'那具体呢',self.now,[{'role':'user','content':'你做什么工作'}]).name,'job_title')
 def test_repair_sees_history_and_ordinary_draft_unchanged(self):
  seen=[]
  async def fix(messages):seen.extend(messages);return '我做互联网大厂的社交产品经理呀。'
  h=[{'role':'user','content':'你做什么工作'},{'role':'assistant','content':'我做产品'}]
  r=asyncio.run(verify_draft(self.p,'那具体呢',self.now,'做设计',fix,h));self.assertEqual(r[1],'repaired_model');self.assertIn('最近对话',seen[1]['content']);self.assertIn('我做产品',seen[1]['content']);seen.clear()
  self.assertEqual(asyncio.run(verify_draft(self.p,'今天的小事挺开心',self.now,'快讲讲，我听着呢',fix,h))[1],'model');self.assertFalse(seen)
if __name__=='__main__':unittest.main()

class S1V5Test(unittest.TestCase):
 def setUp(self):
  import reply_guard_s1 as s
  self.s=s;self.p=P.load_persona();self.now=dt.datetime(2026,11,13,16,tzinfo=P.TZ)
 def test_class_and_relationship_are_not_job_questions(self):
  self.assertEqual(self.s.contract_for(self.p,'你的运动课排在哪两个工作日',self.now).name,'class_schedule')
  c=self.s.contract_for(self.p,'我们开始交往是2025年哪月',self.now);self.assertEqual(c.name,'relationship_timeline');self.assertFalse(c.accepts('2025年8月15日'))
 def test_acknowledgement_does_not_require_fact_dump(self):
  self.assertIsNone(self.s.contract_for(self.p,'以后我就按社交方向介绍你，不说设计师了',self.now))
 def test_acute_family_distress_precedes_persistent_crying(self):
  self.assertEqual(self.s.contract_for(self.p,'家里人住院后我一直绷着，刚走出病房想哭',self.now).name,'family_illness')
 def test_sparse_focus_and_safety(self):
  h=[{'role':'user','content':'不是工作，是家里的小误会'}]
  self.assertIn('本轮接话提醒',self.s.build_system_prompt(self.p,self.now,'不是生病住院，就是误会',h));self.assertEqual(self.s.build_system_prompt(self.p,self.now,'今天开心的小事',h),P.build_system_prompt(self.p,self.now,current_message='今天开心的小事'))
  for u in ['我翻出护栏后僵在那里','刀在手边，我怕割伤自己','我疼得喘不过气','腹痛让我站不稳']:
   self.assertIsNotNone(self.s.urgent_reply(u),u)
