"""Failure, retry and historical fallback isolation, using a temporary database."""
import asyncio
import importlib
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'web'))


class MainFailureHistoryTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.modules_before = {name: sys.modules.get(name) for name in ['app', 'compare']}
        # Import with existing defaults only if necessary; tests normally import
        # app elsewhere, so always patch DB_PATH before the exercised operations.
        self.env = patch.dict('os.environ', {
            'EVE_DB': str(Path(self.tmp.name) / 'initial.sqlite'),
            'EVE_COMPARE_DB': str(Path(self.tmp.name) / 'compare.sqlite'),
            'EVE_COMPARE_CONFIG': str(Path(self.tmp.name) / 'compare.json'),
        })
        self.env.start()
        self.app = importlib.import_module('app')
        self.db = patch.object(self.app, 'DB_PATH', str(Path(self.tmp.name) / 'main.sqlite'))
        self.db.start()
        self.app.init_db()

    def tearDown(self):
        self.db.stop()
        self.env.stop()
        for name, previous in self.modules_before.items():
            if previous is None:
                sys.modules.pop(name, None)
        self.tmp.cleanup()

    def test_generation_failure_then_retry_persists_one_complete_pair(self):
        from fastapi import HTTPException
        from reply_runtime import Reply
        app = self.app
        with patch.object(app, 'generate_reply', AsyncMock(side_effect=RuntimeError('synthetic offline'))):
            with self.assertLogs('app', level='ERROR'), self.assertRaises(HTTPException) as error:
                asyncio.run(app.chat(app.ChatIn(message='合成重试消息')))
        self.assertEqual(error.exception.status_code, 503)
        with app.db() as c:
            self.assertEqual(c.execute('SELECT COUNT(*) FROM messages').fetchone()[0], 0)
        with patch.object(app, 'generate_reply', AsyncMock(return_value=Reply('接着聊吧', 'model', ''))):
            result = asyncio.run(app.chat(app.ChatIn(message='合成重试消息')))
        self.assertEqual(result['source'], 'model')
        self.assertEqual(app.recent_history(20), [{'role':'user','content':'合成重试消息'}, {'role':'assistant','content':'接着聊吧'}])

    def test_legacy_fallback_orphans_and_limit_are_excluded_without_deletion(self):
        app = self.app
        app.save_exchange('旧的完成问题', '旧的完成回复', source='model')
        app.save('user', '旧的失败问题')
        app.save('eve', '在开会呢，等下回你哦', source='fallback')
        app.save('user', '旧的悬空问题')
        app.save_exchange('新的完成问题', '新的完成回复', source='safety_guard')
        expected = [{'role':'user','content':'旧的完成问题'}, {'role':'assistant','content':'旧的完成回复'},
                    {'role':'user','content':'新的完成问题'}, {'role':'assistant','content':'新的完成回复'}]
        self.assertEqual(app.recent_history(20), expected)
        self.assertEqual(app.recent_history(1), expected[-2:])
        self.assertEqual(app.recent_history(0), [])
        with app.db() as c:
            self.assertEqual(c.execute('SELECT COUNT(*) FROM messages').fetchone()[0], 7)

    def test_exchange_insert_rolls_back_both_sides_on_storage_failure(self):
        app = self.app
        with app.db() as c:
            c.execute("CREATE TRIGGER reject_reply BEFORE INSERT ON messages WHEN NEW.role='eve' BEGIN SELECT RAISE(ABORT,'synthetic storage failure'); END")
        import sqlite3
        with self.assertRaises(sqlite3.IntegrityError):
            app.save_exchange('合成问题', '合成回复', source='model')
        with app.db() as c:
            self.assertEqual(c.execute('SELECT COUNT(*) FROM messages').fetchone()[0], 0)

    def test_b0_and_legacy_followup_do_not_reapply_old_risk_scope(self):
        import httpx
        import prompt as P
        import reply_runtime as R
        import datetime as dt
        original_client = httpx.AsyncClient
        for version in [2, 3]:
            for message in ['看了部电影，主角在天台想跳，我哭死了', '我没有在天台边缘，只是在楼顶晒衣服']:
                seen = []
                def respond(request):
                    seen.append(request)
                    return httpx.Response(200, json={'choices':[{'message':{'content':'一条自然回复'}}]})
                def client(*args, **kwargs):
                    return original_client(*args, transport=httpx.MockTransport(respond), **kwargs)
                persona = {**P.load_persona(), 'verified_replies': False, 'verification_policy_version': version}
                with patch.object(R.httpx, 'AsyncClient', client):
                    result = asyncio.run(R.generate_reply(persona, {'url':'http://localhost:8000/v1/chat/completions','model':'baseline'}, message, [], dt.datetime.now(P.TZ)))
                self.assertEqual(result.source, 'model')
                self.assertEqual(len(seen), 1)
