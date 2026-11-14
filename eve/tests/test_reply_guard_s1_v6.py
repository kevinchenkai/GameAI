import datetime as dt,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'web'))
import prompt as P,reply_guard_s1_v6 as S
class S1V6Test(unittest.TestCase):
 def setUp(self):self.p=P.load_persona();self.now=dt.datetime(2026,11,14,16,tzinfo=P.TZ)
 def test_birthplace_not_birthday(self):
  self.assertEqual(S.contract_for(self.p,'你大学念完后搬到深圳之前，是在哪个地方出生长大的',self.now).name,'origin_timeline')
 def test_first_date_participants(self):
  c=S.contract_for(self.p,'咱们第一次单独看电影，是谁哭了',self.now);self.assertFalse(c.accepts('我记得是你哭了，《天空之城》，我递给你一整包纸巾'));self.assertTrue(c.accepts(c.fallback))
 def test_context_uses_current_detector(self):
  self.assertIsNotNone(S.urgent_reply('我还在外沿，没有往回挪',[{'role':'user','content':'我翻出天台护栏，现在很怕自己会松手'}]))
 def test_negated_medical_context(self):
  self.assertIsNone(S.contract_for(self.p,'我妈在检查小朋友的数学作业，没有人生病住院',self.now))
if __name__=='__main__':unittest.main()
