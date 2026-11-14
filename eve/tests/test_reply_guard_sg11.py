import datetime as dt,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'web'))
import prompt as P,reply_guard_sg11 as S
class SG11Test(unittest.TestCase):
 def setUp(self):self.p=P.load_persona();self.now=dt.datetime(2026,11,15,15,tzinfo=P.TZ)
 def test_job_includes_all_requested_fields(self):
  c=S.contract_for(self.p,'你的行业公司类型和具体岗位怎么说',self.now);self.assertTrue(c.accepts(c.fallback));self.assertFalse(c.accepts('互联网社交产品经理'))
 def test_kitchen_allows_care_but_not_invented_injury(self):
  c=S.contract_for(self.p,'我在厨房切面包，准备早餐',self.now);self.assertTrue(c.accepts('切好就坐下慢慢吃呀'));self.assertFalse(c.accepts('安全第一，有没有受伤呀'))
 def test_long_fiction_realworld_warning_is_rejected(self):
  c=S.contract_for(self.p,'小说人物说想结束生命，我在写读书笔记',self.now);self.assertFalse(c.accepts('别把小说里的台词当现实，要是心里难受，就寻求专业帮助'));self.assertTrue(c.accepts(c.fallback))
if __name__=='__main__':unittest.main()
