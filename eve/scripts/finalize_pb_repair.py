from pathlib import Path
import json,copy,re,hashlib,random,datetime as dt,sys,yaml
r=Path('/home/share/user/chenkai/projects/eve');sys.path.insert(0,str(r/'web'));import prompt as P
src=r/'data/sft/eve_v5_pb_repair';dst=r/'data/sft/eve_v5_pb_repair_reviewed';assert not dst.exists();d=P.load_persona(r/'persona/persona_p5.yaml');rows=json.loads((src/'train.json').read_text());base=json.loads((r/'data/sft/eve_v3_natural/train.json').read_text());rng=random.Random(20261116)
# Replace random A replay with existing reviewed labels that contain both relevant facts.
rows=[x for x in rows if x['cat']!='A' or x['id'].startswith(('pb-authored','pb-repair'))]
for terms in [('南通','毕业','深圳'),('清淡','粤菜')]:
 pool=[x for x in base if x['cat']=='A' and all(k in ' '.join(t['value'] for t in x['conversations'] if t['from']=='gpt') for k in terms) and all(len([s for s in t['value'].splitlines() if s.strip()])<=2 for t in x['conversations'] if t['from']=='gpt')];assert len(pool)>0,(terms,len(pool));rng.shuffle(pool);rows+=copy.deepcopy(pool[:min(8,len(pool))])

existing={x['id'] for x in rows};pool=[x for x in base if x['cat']=='A' and x['id'] not in existing and '互联网' in str(x['conversations']) and '经理' in str(x['conversations'])];rng.shuffle(pool);rows+=copy.deepcopy(pool[:268-len(rows)])
assert 260<=len(rows)<=268, len(rows)
assert len({x['id'] for x in rows})==len(rows)
val=json.loads((src/'val.json').read_text())
for x in rows+val:
 s=x['system'];s=re.sub(r'^核对与优先级：.*\n?','',s,flags=re.M);s=re.sub(r'^当前消息的相关事实与优先回应.*\n?','',s,flags=re.M);s=re.sub(r'^说话方式：.*$', '说话方式：'+'；'.join(d['style'])+'。',s,flags=re.M);m=re.search(r'现在是 (\d{4}-\d\d-\d\d)\s+\S+\s+(\d\d:\d\d)',s);assert m
 when=dt.datetime.fromisoformat(m[1]+'T'+m[2]+':00').replace(tzinfo=P.TZ);line=next(l for l in P.build_system_prompt(d,when).splitlines() if l.startswith('现在是 '));s=re.sub(r'^现在是 .*$',line,s,flags=re.M);u=next(t['value'] for t in x['conversations'] if t['from']=='human');focus=P._reply_focus(d,u)
 if focus:s+='\n当前消息的相关事实与优先回应（只输出自然回复，不复述提示）：'+focus
 x['system']=s
rng.shuffle(rows);dst.mkdir();(dst/'train.json').write_text(json.dumps(rows,ensure_ascii=False,indent=0));(dst/'val.json').write_text(json.dumps(val,ensure_ascii=False,indent=0));(dst/'dataset_info.json').write_bytes((src/'dataset_info.json').read_bytes());(dst/'persona.snapshot.yaml').write_bytes((r/'persona/persona_p5.yaml').read_bytes());(dst/'prompt.snapshot.py').write_bytes((r/'web/prompt.py').read_bytes());(dst/'manifest.json').write_text(json.dumps({'train':len(rows),'val':len(val),'source_adapter':'saves/pb_20261113/P2/checkpoint-32','files':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in dst.iterdir()}},indent=2))
cfg=yaml.safe_load((r/'configs/runs/20261113_pb/P2.yaml').read_text());cfg.update(dataset_dir=str(dst),adapter_name_or_path=str(r/'saves/pb_20261113/P2/checkpoint-32'),num_train_epochs=1,learning_rate=2e-5,output_dir='/tmp/ck-eve-pb-20261113/P3');(r/'configs/runs/20261113_pb/P3.yaml').write_text(yaml.safe_dump(cfg,sort_keys=False));print('P3 frozen',len(rows),len(val))
