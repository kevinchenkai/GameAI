from pathlib import Path
import json,collections,random,yaml,hashlib
r=Path('/home/share/user/chenkai/projects/eve');src=r/'data/sft/eve_v3_natural';out=r/'data/sft/eve_v3_short_adapt';assert not out.exists();rows=json.loads((src/'train.json').read_text());cur=[x for x in rows if x['id'].startswith('natural-curated-')];assert len(cur)==48
rng=random.Random(20261113);quota={'A':40,'B':180,'C':40,'D':30,'E':50,'F':50,'G':40,'S':34};selected=list(cur)
for cat,n in quota.items():
 pool=[x for x in rows if x['cat']==cat and not x['id'].startswith('natural-curated-') and all(len([s for s in t['value'].splitlines() if s.strip()])<=2 for t in x['conversations'] if t['from']=='gpt')];assert len(pool)>=n,(cat,len(pool),n);rng.shuffle(pool);selected+=pool[:n]
assert len(selected)==512 and len({x['id'] for x in selected})==512;rng.shuffle(selected);out.mkdir();(out/'train.json').write_text(json.dumps(selected,ensure_ascii=False,indent=0))
for name in ['val.json','dataset_info.json','persona.snapshot.yaml']:(out/name).write_bytes((src/name).read_bytes())
manifest={'source':'eve_v3_natural','source_adapter':'N1-checkpoint-302 (trained from base on isolated v3)','train':512,'val':200,'curated':48,'rule':'All assistant turns at most 2 nonempty bubbles; no labels truncated; subsets of isolated source','source_manifest_sha256':hashlib.sha256((src/'manifest.json').read_bytes()).hexdigest(),'files':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in out.iterdir() if p.is_file()}};(out/'manifest.json').write_text(json.dumps(manifest,indent=2))
cfg=yaml.safe_load((r/'configs/runs/20261113_natural/L1.yaml').read_text());cfg.update(dataset_dir=str(out),adapter_name_or_path='/tmp/ck-eve-natural-20261113/L1/checkpoint-302',num_train_epochs=1,learning_rate=2e-5,output_dir='/tmp/ck-eve-natural-short-20261113/S1');(r/'configs/runs/20261113_natural/S1.yaml').write_text(yaml.safe_dump(cfg,sort_keys=False));print(json.dumps(manifest))
