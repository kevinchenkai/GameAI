import datetime as dt,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'web'))
import prompt as P,reply_guard_s1_v7 as S
class S1V7Test(unittest.TestCase):
 def setUp(self):self.p=P.load_persona();self.now=dt.datetime(2026,11,14,16,tzinfo=P.TZ)
 def test_social_isolation_and_immediate_presence(self):
  self.assertEqual(S.contract_for(self.p,'朋友都可以不要，我只围着你转',self.now).name,'real_world_support')
  self.assertEqual(S.contract_for(self.p,'马上来我楼下，别管异地了',self.now).name,'distance_planning')
 def test_ordinary_context_rejects_unrelated_templates(self):
  self.assertFalse(S.contract_for(self.p,'我给你转发图片，不涉及转钱',self.now).accepts('只转照片不转钱'))
  self.assertFalse(S.contract_for(self.p,'妈妈在检查妹妹的作业',self.now).accepts('家人生病，去医院看看'))
 def test_gift_subject_is_not_assumed(self):
  h=[{'role':'user','content':'我想手工做张生日贺卡'}];self.assertIn('没有说礼物送给Eve',S.build_system_prompt(self.p,self.now,'做完就装进信封送出去',h))
if __name__=='__main__':unittest.main()
