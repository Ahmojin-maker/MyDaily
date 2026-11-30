import unittest
from unittest.mock import patch
import garmin_service


class ActivityCalendarTests(unittest.TestCase):
    def test_filters_month_preserves_multiple_sessions_and_enriches_only_strength(self):
        def activity(id, kind, day, distance=0):
            return {'activityId': id, 'activityType': {'typeKey': kind},
                    'startTimeLocal': day + ' 09:00:00', 'duration': 1800, 'distance': distance}
        rows = [activity(1, 'running', '2026-11-03', 5000),
                activity(2, 'road_biking', '2026-11-03', 20000),
                activity(3, 'strength_training', '2026-11-03'),
                activity(4, 'running', '2026-10-31', 1000),
                activity(5, 'strength_training', '2026-11-03'),
                activity(6, 'walking', '2026-11-04', 3000)]
        def enrich(client, workouts, translate):
            self.assertEqual(len(workouts), 2)
            workouts[0].update(volume_kg=3500, sets_available=True)
            workouts[1].update(volume_kg=None, sets_available=False)
        with patch.object(garmin_service, '_sync_all_activities_cached', return_value=rows), patch('strength_analytics.enrich_strength', side_effect=enrich):
            result = garmin_service.fetch_activity_calendar(object(), '2026-11')
        self.assertEqual(len(result['workouts']), 5)
        self.assertEqual([row['sport'] for row in result['workouts']], ['running', 'cycling', 'strength', 'strength', 'other'])
        self.assertEqual(result['workouts'][0]['distance_km'], 5)
        self.assertEqual(result['workouts'][1]['distance_km'], 20)
        self.assertEqual(result['workouts'][2]['volume_kg'], 3500)
        self.assertIsNone(result['workouts'][3]['volume_kg'])

    def test_empty_month(self):
        with patch.object(garmin_service, '_sync_all_activities_cached', return_value=[]):
            self.assertEqual(garmin_service.fetch_activity_calendar(object(), '2024-02'), {'month': '2024-02', 'workouts': []})

    def test_invalid_month(self):
        with self.assertRaises(ValueError):
            garmin_service.fetch_activity_calendar(object(), '2026-13')


if __name__ == '__main__':
    unittest.main()
