import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import garmin_service as g
import strength_analytics as strength

class MetricsTests(unittest.TestCase):
    def test_actual_muscle_volume(self):
        class Client:
            def get_activity_exercise_sets(self, _):
                return {"exerciseSets": [
                    {"setType":"ACTIVE", "repetitionCount":10,"weight":20000,"exercises":[{"category":"BENCH_PRESS","name":"BENCH_PRESS"}]},
                    {"setType":"ACTIVE", "repetitionCount":5,"weight":40000,"exercises":[{"category":"SQUAT","name":"SQUAT"}]},
                    {"setType":"ACTIVE", "repetitionCount":10,"weight":0,"exercises":[{"category":"BENCH_PRESS","name":"PUSH_UP"}]},
                    {"setType":"REST", "repetitionCount":10,"weight":90000,"exercises":[{"category":"BENCH_PRESS"}]}]}
        rows=[{"id":"1","date":"2026-12-01"}]
        with tempfile.TemporaryDirectory() as folder, patch.object(strength,'__file__',str(Path(folder)/'strength.py')):
            strength.enrich_strength(Client(),rows,lambda name,category:name or category)
        self.assertEqual(rows[0]['volume_kg'],400)
        self.assertEqual(rows[0]['muscle_volumes'],{'胸部':200,'臀腿':200})
        self.assertEqual(rows[0]['region_volumes'],{'chest':200,'quadriceps':200,'gluteal':200})
        self.assertEqual(rows[0]['muscle_sets']['胸部'],2)

    def test_single_workout_summary_is_isolated(self):
        calls = []
        class Client:
            def get_activity(self, _):
                return {"activityTypeDTO":{"typeKey":"strength_training"}, "summaryDTO":{"startTimeLocal":"2026-12-02T10:00:00", "duration":600}}
            def get_activity_splits(self, _): return {}
            def get_activity_details(self, *_): return {}
            def get_activity_exercise_sets(self, activity_id):
                calls.append(activity_id)
                return {"exerciseSets":[{"setType":"ACTIVE", "repetitionCount":8, "weight":50000, "exercises":[{"category":"BENCH_PRESS", "name":"BENCH_PRESS"}]}]}
        with tempfile.TemporaryDirectory() as folder, patch.object(g, "ACT_FULL_CACHE_DIR", Path(folder)), patch.object(strength, "__file__", str(Path(folder)/"strength.py")), patch.object(g, "_fetch_activity_enrichment", return_value={}), patch.object(g, "fetch_run_route", return_value=[]):
            detail = g.fetch_workout_detail(Client(), "123")
        self.assertEqual(calls, ["123"])
        self.assertEqual(detail["strength_summary"]["muscle_volumes"], {"胸部":400})
        self.assertEqual(detail["strength_summary"]["region_volumes"], {"chest":400})
        self.assertEqual(detail["strength_summary"]["volume_kg"], 400)

    def test_cycling_speed_and_cadence(self):
        class Client:
            def get_activity(self, _):
                return {'activityTypeDTO':{'typeKey':'road_biking'}, 'summaryDTO':{'distance':10000,'duration':1200,'averageSpeed':8.333,'averageMovingSpeed':9,'maxSpeed':15,'averageBikeCadence':82}}
            def get_activity_splits(self, _):
                return {'lapDTOs':[{'distance':10000,'duration':1200,'averageBikeCadence':85}]}
            def get_activity_details(self, *_):
                return {'metricDescriptors':[{'key':'directSpeed','metricsIndex':0}], 'activityDetailMetrics':[{'metrics':[12]},{'metrics':[0]},{'metrics':[2]}]}
        with tempfile.TemporaryDirectory() as folder, patch.object(g,'ACT_FULL_CACHE_DIR',Path(folder)), patch.object(g,'_fetch_activity_enrichment',return_value={}), patch.object(g,'fetch_run_route',return_value=[]):
            d=g.fetch_workout_detail(Client(),'1')
        self.assertEqual(d['overview']['avg_speed_kmh'],30)
        self.assertEqual(d['overview']['max_speed_kmh'],54)
        self.assertEqual(d['splits'], [])
        self.assertEqual(d['splits_source'], 'unavailable')
        self.assertTrue(d['split_warning'])
        self.assertEqual(d['running_dynamics']['cycling_cadence'],82)
        self.assertEqual(d['charts']['speed_kmh'],[43.2,0,7.2])

if __name__ == '__main__': unittest.main()
