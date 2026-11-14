import json,sys,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from fastapi import HTTPException
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'web'))
import review as R

class ReviewRoundsTest(unittest.TestCase):
 def test_new_round_isolated_from_legacy_votes_and_unknown_ids(self):
  with tempfile.TemporaryDirectory()as td:
   d=Path(td);folder=d/'review_rounds/new-round';folder.mkdir(parents=True);(folder/'manifest.json').write_text(json.dumps({'reviewable':True,'title':'test'}));(folder/'queue.jsonl').write_text(json.dumps({'id':'new-1','cat':'C','time':'2026-11-14T16:20:00','turns':[{'role':'user','text':'test'},{'role':'eve','text':'reply'}]})+'\n');legacy=d/'human_review.json';legacy.write_text('{"old-1":"keep"}')
   with patch.object(R,'DATA',d),patch.object(R,'OUT',legacy):
    self.assertEqual(len(R.items('new-round')['items']),1)
    R.review(R.Verdict(id='new-1',verdict='keep'),'new-round');self.assertEqual(R._load('new-round'),{'new-1':'keep'});self.assertEqual(json.loads(legacy.read_text()),{'old-1':'keep'})
    with self.assertRaises(HTTPException):R.review(R.Verdict(id='old-1',verdict='drop'),'new-round')
    R.review(R.Verdict(id='new-1',verdict='clear'),'new-round');self.assertEqual(R._load('new-round'),{})
 def test_unknown_and_traversal_rounds_are_not_readable(self):
  with self.assertRaises(HTTPException):R.items('../m2')
  with self.assertRaises(HTTPException):R.items('unpublished-fake-round')

if __name__=='__main__':unittest.main()
