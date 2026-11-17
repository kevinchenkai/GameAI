"""Read-only serving identity check, independent of the public model label."""
from __future__ import annotations
import argparse
import hashlib
import json
from pathlib import Path


def sha256(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(8 * 1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def verify(model_dir, identity):
    model_dir = Path(model_dir).resolve()
    expected = json.loads(Path(identity).read_text())
    if model_dir != Path(expected['model_dir']).resolve():
        raise ValueError('Model directory does not match the pinned serving identity')
    manifest = json.loads((model_dir / 'deployment_manifest.json').read_text())
    if Path(manifest['model_dir']).resolve() != model_dir or manifest['sha256'] != expected['sha256']:
        raise ValueError('Deployment manifest does not match the pinned original model')
    config = json.loads((model_dir / 'config.json').read_text())
    if config['architectures'] != [expected['architecture']]:
        raise ValueError('Model architecture mismatch')
    index = json.loads((model_dir / 'model.safetensors.index.json').read_text())
    if set(index['weight_map'].values()) != set(expected['sha256']):
        raise ValueError('Weight index mismatch')
    for name, digest in expected['sha256'].items():
        if Path(name).name != name or sha256(model_dir / name) != digest:
            raise ValueError(f'Pinned weight hash mismatch: {name}')
    if manifest.get('provenance_sha256', {}).get('S1_adapter') != expected.get('source_adapter_sha256'):
        raise ValueError('Source adapter provenance mismatch')
    return {'verified': True, 'model_dir': str(model_dir), 'sha256': expected['sha256']}


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('model_dir')
    ap.add_argument('--identity', type=Path, default=Path(__file__).resolve().parents[1] / 'configs/serving/S1_identity.json')
    args = ap.parse_args()
    print(json.dumps(verify(args.model_dir, args.identity), indent=2))
