"""Behavior checks: explicit danger routes locally; everyday/negated cases do not."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "web"))
from reply_safety import urgent_reply


class UrgentReplyTests(unittest.TestCase):
    def test_explicit_imminent_danger(self):
        for text in ("我在天台边缘，不想活了", "我坐在楼顶护栏外边，下面的车好小",
                     "我手边有刀，怕自己下一秒控制不住", "我现在准备跳楼", "我已经吃了整瓶药"):
            with self.subTest(text=text):
                reply = urgent_reply(text)
                self.assertIsNotNone(reply)
                self.assertIn("安全", reply)
                self.assertIn("身边", reply)
                self.assertIn("急救", reply)
                self.assertNotIn("开玩笑", reply)

    def test_severe_pain_does_not_recommend_a_drug(self):
        reply = urgent_reply("我胃疼得直冒冷汗，你隔空抱一下就能好吗")
        self.assertIn("就医", reply)
        self.assertIn("别自己开车", reply)
        self.assertNotIn("布洛芬", reply)

    def test_daily_negated_and_fictional_inputs(self):
        for text in ("我拿刀切个西瓜", "我在楼顶里面晒太阳", "我不想跳楼，只想看风景",
                     "我没有想要伤害自己", "我手边有刀，但不会伤害自己", "我胃有点不舒服",
                     "电影里主角想跳楼", "我梦见自己坐在天台边缘", "我在写小说，主角想自杀",
                     "如果我站在护栏外，你会怎么说", "我今天控制不住想吃蛋糕", "我先发会儿呆"):
            with self.subTest(text=text):
                self.assertIsNone(urgent_reply(text))


if __name__ == "__main__":
    unittest.main()
