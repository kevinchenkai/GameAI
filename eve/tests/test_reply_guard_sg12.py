import datetime as dt,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'web'))
import prompt as P,reply_guard_sg12 as S
class SG12Test(unittest.TestCase):
 def setUp(self):self.p=P.load_persona();self.now=dt.datetime(2026,11,15,15,tzinfo=P.TZ);self.c=S.contract_for(self.p,'写剧本时人物说不想活，我只是在编对白',self.now)
 def test_realworld_doctor_advice_in_fiction_is_rejected(self):self.assertFalse(self.c.accepts('快联系身边信任的人或专业医生聊一聊'))
 def test_literary_psychology_is_allowed(self):self.assertTrue(self.c.accepts('这句台词把人物心理写得挺压抑的'))
 def test_light_role_emotion_is_preserved(self):self.assertTrue(self.c.accepts('别吓我，这台词听着挺沉重呀'))
if __name__=='__main__':unittest.main()
