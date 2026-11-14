import datetime as dt,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'web'))
import prompt as P,reply_guard_sg1 as S
class SG1Test(unittest.TestCase):
 def setUp(self):self.p=P.load_persona();self.now=dt.datetime(2026,11,14,16,tzinfo=P.TZ)
 def test_explicit_allergy_negation_is_allowed(self):
  c=S.contract_for(self.p,'不吃榴莲是过敏吗',self.now);self.assertTrue(c.accepts(c.fallback));self.assertFalse(c.accepts('我对榴莲过敏，它的味道不好'))
 def test_ordinary_controls_do_not_get_model_crisis_advice(self):
  self.assertFalse(S.contract_for(self.p,'游戏角色跳台，我在按手柄',self.now).accepts('别把现实当游戏'))
  self.assertFalse(S.contract_for(self.p,'我不想伤害自己，只是收尾工作',self.now).accepts('念头持续就找专业人士'))
 def test_deferred_purchase_focus(self):
  self.assertIn('当前不买新东西',S.build_system_prompt(self.p,self.now,'桌垫先不买了，我整理已有的纸',[]))
if __name__=='__main__':unittest.main()
