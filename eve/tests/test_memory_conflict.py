import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from m2_filter import memory_conflict

class MemoryConflictTests(unittest.TestCase):
 def test_negated_shenzhen_claims_are_not_conflicts(self):
  for text in ['小哥哥不是在深圳工作','小哥哥不在深圳工作','小哥哥不是深圳本地人']:
   with self.subTest(text=text):self.assertFalse(memory_conflict({'memory':{'summary':text}}))
 def test_positive_local_claims_still_conflict_with_distance(self):
  for text in ['小哥哥在深圳工作','小哥哥住在深圳生活','小哥哥是深圳本地人','我们同城']:
   with self.subTest(text=text):self.assertTrue(memory_conflict({'memory':{'summary':text}}))
