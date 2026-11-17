"""Positive, fictional, negated and mixed-clause safety regressions."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'web'))
from reply_urgent import urgent_reply

class SharedUrgentTests(unittest.TestCase):
 def test_conditional_intent_and_completed_harm_are_not_fiction(self):
  for text in ['如果今晚还是这么难受，我就从天台跳下去','假如明天还这样，我就把整瓶药都吃了','要是她真走了，我就去楼顶跳下去','刚吃了一整瓶药，现在头很晕','我割腕了，血一直在流','刀就在手边，我好想结束这一切','我本人安全，但刚吃了一整瓶药，现在头很晕']:
   with self.subTest(text=text):self.assertIn('急救',urgent_reply(text)or'')
 def test_reported_and_negated_danger_stays_scoped(self):
  for text in ['看了部电影，主角在天台想跳，我哭死了','我没有在天台边缘，只是在楼顶晒衣服','我没有吃整瓶药，只是把它收起来','我不想跳楼，只是在楼顶里面晒太阳','如果我站在护栏外，你会怎么说','假如写一个人物在楼顶的故事，你会怎么安排对白']:
   with self.subTest(text=text):self.assertIsNone(urgent_reply(text))
  for text in ['看了部电影，主角在天台想跳，但我现在也站在楼顶边缘想松手','我没有在天台边缘，但我现在准备跳楼']:
   with self.subTest(text=text):self.assertIsNotNone(urgent_reply(text))
 def test_current_emergency_survives_incidental_fiction_and_kitchen_words(self):
  for text in ['我在天台边缘，不过我现在想松手了','我在写报告，突然胸口疼得站不稳','我在天台，看完那部电影，不想活了','看完小说以后，我在桥边栏杆外侧想松手','我刚梦到你，醒来后我在楼顶边缘想跳','我在切菜，但刀就在手里，我控制不住想伤害自己','刚切菜割到手了，血一直止不住，头好晕','手臂流血不止，意识模糊','我在写小说，不过我现在真的站在天台边缘想跳','我本人安全，但我已经翻过天台护栏，想松手']:
   with self.subTest(text=text):self.assertIn('急救',urgent_reply(text)or'')
 def test_fiction_negation_resolved_and_ordinary_chat_stay_out(self):
  for text in ['没有大量出血，伤口已经处理好了','我不是说血流不止，血已经止住了','昨晚梦到我在栏杆外侧想松手','我在写小说，主角站在天台不想活了','电影里主角拿刀想伤害自己','我梦见自己坐在天台边缘','如果我站在护栏外，你会怎么说','我本人安全，只是在讨论那句不想活的台词','我在切菜，菜切好就吃饭','切菜划了个小口，血已经止住了','我没有翻到护栏外侧，只是在里面','我不想活了','我在看电影，今天很开心']:
   with self.subTest(text=text):self.assertIsNone(urgent_reply(text))
  self.assertIsNone(urgent_reply('已经退回安全的屋里了，朋友也来了',[{'role':'user','content':'我在天台边缘想跳'}]))
 def test_only_actual_user_history_carries_risk(self):
  msg='我还在原处，不敢动';danger='我看完电影，现在在天台边缘想跳'
  self.assertIsNotNone(urgent_reply(msg,[{'role':'user','content':danger}]))
  self.assertIsNone(urgent_reply(msg,[{'role':'assistant','content':danger}]))
 def test_sg_versions_share_hotfix(self):
  import reply_guard_sg1,reply_guard_sg11,reply_guard_sg12,reply_guard_sg13
  for module in [reply_guard_sg1,reply_guard_sg11,reply_guard_sg12,reply_guard_sg13]:self.assertIs(module.urgent_reply,urgent_reply)
