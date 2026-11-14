import json,hashlib,sys
from pathlib import Path
from safetensors import safe_open
p=Path(sys.argv[1]);index=json.loads((p/'model.safetensors.index.json').read_text());expected=index['weight_map'];actual={};hashes={}
for name in sorted(set(expected.values())):
 f=p/name;assert f.is_file();h=hashlib.sha256()
 with f.open('rb') as reader:
  for chunk in iter(lambda:reader.read(8*1024*1024),b''):h.update(chunk)
 hashes[name]=h.hexdigest()
 with safe_open(str(f),framework='pt',device='cpu') as sf:
  for key in sf.keys():assert key not in actual;actual[key]=name
assert actual==expected
cfg=json.loads((p/'config.json').read_text());assert cfg['architectures']==['Qwen3_5ForConditionalGeneration']
result={'model_dir':str(p),'sha256':hashes,'tensors':len(actual),'weight_bytes':sum((p/n).stat().st_size for n in hashes),'index_verified':True,'architecture':cfg['architectures'][0]};(p/'deployment_manifest.json').write_text(json.dumps(result,indent=2));print(json.dumps({k:v for k,v in result.items() if k!='sha256'}))
