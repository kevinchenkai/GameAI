from pathlib import Path
import json,hashlib,yaml
r=Path('/home/share/user/chenkai/projects/eve');src=r/'data/sft/eve_v4_pb';dst=r/'data/sft/eve_v4_pb_reviewed';assert not dst.exists();dst.mkdir()
rows=json.loads((src/'train.json').read_text());excluded=['pb-authored-12-03'];kept=[x for x in rows if x['id'] not in excluded];assert len(kept)==498
(dst/'train.json').write_text(json.dumps(kept,ensure_ascii=False,indent=0))
for name in ['val.json','dataset_info.json','persona.snapshot.yaml']:(dst/name).write_bytes((src/name).read_bytes())
report={'source':'eve_v4_pb','authored_reviewed':99,'authored_retained':98,'replay':400,'train':498,'val':200,'excluded_after_review':excluded,'reason':'Photo request reply judged insufficiently specific by one judge; conservatively omit instead of rewriting approved data','source_manifest_sha256':hashlib.sha256((src/'manifest.json').read_bytes()).hexdigest()};(dst/'preparation_report.json').write_text(json.dumps(report,indent=2));(dst/'manifest.json').write_text(json.dumps({'files':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in dst.iterdir()},'source_adapter':'saves/natural_20261113/S1'},indent=2))
p=r/'configs/runs/20261113_pb/P2.yaml';cfg=yaml.safe_load(p.read_text());cfg['dataset_dir']=str(dst);p.write_text(yaml.safe_dump(cfg,sort_keys=False));print(json.dumps(report))
