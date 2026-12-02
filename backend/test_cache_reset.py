import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import garmin_service as g

class CacheResetTests(unittest.TestCase):
    def test_clear_only_derived_json_and_full_backfill_after_reset(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            with patch.object(g,'BASE_DIR',root),patch.object(g,'ACT_DETAIL_CACHE_DIR',root/'data/activity_detail_cache'),patch.object(g,'ACT_FULL_CACHE_DIR',root/'data/activity_full_cache'),patch.object(g,'ALL_ACTS_CACHE_FILE',root/'data/all_activities_cache.json'):
                folders=['activity_detail_cache','activity_full_cache','strength_analytics','run_routes','garmin_cache','brief_cache']
                for name in folders:
                    p=root/'data'/name;p.mkdir(parents=True);(p/'old.json').write_text('{}')
                g.ALL_ACTS_CACHE_FILE.write_text(json.dumps({'updated_at':9999999999,'activities':[{'activityId':1}]}))
                untouched=root/'data/voice_notes';untouched.mkdir();(untouched/'memo.json').write_text('{}')
                (root/'.env').write_text('credentials')
                self.assertEqual(g.clear_activity_caches(),7)
                self.assertTrue((untouched/'memo.json').exists());self.assertTrue((root/'.env').exists())
                class Client:
                    def get_activities(self,offset,size):
                        self.request=(offset,size)
                        return [{'activityId':1,'activityName':'renamed historical workout','startTimeLocal':'2020-01-01 10:00:00'}]
                client=Client();data=g._sync_all_activities_cached(client)
                self.assertEqual(client.request,(0,100));self.assertEqual(data[0]['activityName'],'renamed historical workout')
    def test_reset_waits_for_inflight_cached_writer(self):
        from threading import Event, Thread
        entered, finish, cleared = Event(), Event(), Event()
        @g.serialized_cache
        def writer():
            entered.set()
            finish.wait(2)
        def reset():
            with g.ACTIVITY_CACHE_LOCK:
                cleared.set()
        worker=Thread(target=writer);worker.start();self.assertTrue(entered.wait(1))
        cleaner=Thread(target=reset);cleaner.start();self.assertFalse(cleared.wait(0.05))
        finish.set();worker.join(2);cleaner.join(2);self.assertTrue(cleared.is_set())
    def test_reset_endpoint_requires_owner_token(self):
        import server
        from fastapi.testclient import TestClient
        with patch.object(server,'_get_api_secret',return_value='cache-test-owner'),patch.object(server,'clear_activity_caches',return_value=7) as clear:
            client=TestClient(server.app)
            self.assertEqual(client.post('/api/garmin/cache/reset').status_code,401)
            clear.assert_not_called()
            response=client.post('/api/garmin/cache/reset',headers={'X-API-Token':'cache-test-owner'})
            self.assertEqual(response.status_code,200)
            self.assertEqual(response.json(),{'ok':True,'removed':7})
            clear.assert_called_once()
    def test_failed_backfill_does_not_save_empty_success(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(g,'ALL_ACTS_CACHE_FILE',Path(folder)/'all.json'),patch.object(g,'_safe_call',return_value=(None,'offline')):
            with self.assertRaises(RuntimeError):g._sync_all_activities_cached(type('OfflineClient',(),{'get_activities':lambda *args:None})())
            self.assertFalse(g.ALL_ACTS_CACHE_FILE.exists())

if __name__=='__main__':unittest.main()
