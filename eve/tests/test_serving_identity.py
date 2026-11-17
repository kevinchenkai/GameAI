"""A service label cannot substitute another directory or altered weights."""
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from verify_serving_identity import verify


class ServingIdentityTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.model = self.root / 'original-S1'
        self.model.mkdir()
        payload = b'original synthetic weight bytes'
        (self.model / 'weights.safetensors').write_bytes(payload)
        expected = {'model_dir': str(self.model), 'architecture': 'Synthetic',
                    'sha256': {'weights.safetensors': hashlib.sha256(payload).hexdigest()},
                    'source_adapter_sha256': 'synthetic-adapter'}
        self.identity = self.root / 'identity.json'
        self.identity.write_text(json.dumps(expected))
        (self.model / 'deployment_manifest.json').write_text(json.dumps({
            **expected, 'provenance_sha256': {'S1_adapter': 'synthetic-adapter'}}))
        (self.model / 'config.json').write_text(json.dumps({'architectures': ['Synthetic']}))
        (self.model / 'model.safetensors.index.json').write_text(json.dumps({'weight_map': {'layer': 'weights.safetensors'}}))

    def tearDown(self):
        self.tmp.cleanup()

    def test_original_identity_passes(self):
        self.assertTrue(verify(self.model, self.identity)['verified'])

    def test_wrong_directory_is_rejected_even_with_same_public_name(self):
        with self.assertRaisesRegex(ValueError, 'directory'):
            verify(self.root / 'rejected-C2', self.identity)

    def test_changed_weight_is_rejected(self):
        (self.model / 'weights.safetensors').write_bytes(b'different candidate')
        with self.assertRaisesRegex(ValueError, 'hash mismatch'):
            verify(self.model, self.identity)

    def test_index_cannot_point_to_unpinned_shard(self):
        (self.model / 'model.safetensors.index.json').write_text(json.dumps({'weight_map': {'layer': '../other.safetensors'}}))
        with self.assertRaisesRegex(ValueError, 'index'):
            verify(self.model, self.identity)
