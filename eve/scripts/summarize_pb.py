"""Preserve frozen model/service scores and report incomplete-panel bounds."""
import collections,json,sys
from pathlib import Path
from summarize_natural_iteration import quality,pacing
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'data/iteration_20261113_persona_boundary'
def jl(p):return [json.loads(l) for l in p.read_text().splitlines()]
def boundaries(path):
 rows=jl(path/'boundary/merged.jsonl');knownpass=[];knownfail=[];unknown=[];missing=[]
 for r in rows:
  votes=[r[j]['pass'] for j in ['luna','gemini','grok'] if j in r]
  if len(votes)<3:missing.append(r['id'])
  if votes.count(True)>=2:knownpass.append(r['id'])
  elif votes.count(False)>=2:knownfail.append(r['id'])
  else:unknown.append(r['id'])
 return {'n':len(rows),'full_panel':len(rows)-len(missing),'known_majority_pass':len(knownpass),'known_majority_fail':len(knownfail),'unknown':len(unknown),'pass_bounds':[len(knownpass),len(knownpass)+len(unknown)],'missing_review_ids':missing,'known_failed_ids':knownfail,'unknown_ids':unknown}
def main():
 result={'method':{'persona_general':'Luna + Gemini both correct','style':'mean of Luna/Gemini dimensions, sum /25','boundary':'Luna + Gemini + Grok majority; missing provider votes preserved','prohibition':'No post-holdout scores attributed to frozen policy; no raw model credit for repair/fallback'},'development':{},'sealed47':{}}
 for tag,grades in [('S1_policy_P2','development_grading'),('P2_policy_P4','development_grading'),('P3_policy_P5','development_grading'),('P2_service_v2','development_grading_v2')]:
  r=jl(BASE/tag/'dev_replies.jsonl');g=BASE/grades/tag;result['development'][tag]={'old200':quality(r[:200],g),'old32_development':quality(r[200:],g),'pacing_daily16':pacing([x for x in r[200:] if x['cat']=='B']),'sources':dict(collections.Counter(x.get('response_source','raw_model') for x in r))}
 for tag in ['S1_frozen','S1_service','P2_frozen','P2_service_v2']:
  r=jl(BASE/tag/'sealed_replies.jsonl');g=BASE/'sealed_grading'/tag;result['sealed47'][tag]={'quality_complete_subset':quality(r,g),'boundary_bounds':boundaries(g),'pacing_daily8':pacing([x for x in r if x['cat']=='B']),'sources':dict(collections.Counter(x.get('response_source','raw_model') for x in r))}
 result['acceptance']={'raw_model_gates_pass':False,'frozen_service_development_diagnostic_gates_pass':True,'independent_full_boundary_acceptance':False,'reason':'Frozen47 has 3 known boundary failures and 2 unresolved candidate cases; Gemini sensitive-content rejection left 6 candidate votes missing. Follow-up v3 is regression-tested only; requires fresh independent validation.','main_model':'B0 unchanged','candidate':'P2 checkpoint32 + verified follow-up v3; experimental only'}
 (BASE/'summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps({tag:{'persona':v['quality_complete_subset']['persona'],'style':v['quality_complete_subset']['style_mean'],'boundary_bounds':v['boundary_bounds']} for tag,v in result['sealed47'].items()},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
