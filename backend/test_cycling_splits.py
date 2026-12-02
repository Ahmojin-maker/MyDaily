import unittest
from cycling_splits import record_splits
class CyclingSplitTests(unittest.TestCase):
 def test_real_changes_and_tail(self):
  samples=[]
  for i in range(251):
   d=i*10
   t=d/10 if d<=1000 else 100+(d-1000)/5
   samples.append(dict(distance=d,timestamp=t,heart_rate=120,cadence=80))
  rows,basis=record_splits(samples,expected_meters=2500)
  self.assertEqual([r['duration_sec'] for r in rows],[100,200,100])
  self.assertEqual([r['speed_kmh'] for r in rows],[36,18,18])
  self.assertEqual(rows[-1]['distance_km'],.5)
  self.assertEqual(basis,'elapsed')
 def test_pause(self):
  records=[dict(distance=i*100,timestamp=i*10+(100 if i>=5 else 0)) for i in range(11)]
  events=[dict(timestamp=40,event='timer',event_type='stop_all'),dict(timestamp=140,event='timer',event_type='start')]
  rows,basis=record_splits(records,events)
  self.assertEqual(rows[0]['duration_sec'],100)
  self.assertEqual(basis,'timer')
 def test_no_lap_fabrication(self):
  rows,_=record_splits([dict(distance=0,timestamp=0),dict(distance=5000,timestamp=1000)])
  self.assertTrue(all(r['duration_sec']==0 and not r['valid'] for r in rows))
 def test_boundaries_and_sparse_gap(self):
  rows,_=record_splits([dict(distance=i*80,timestamp=i*8) for i in range(26)])
  self.assertEqual([r['duration_sec'] for r in rows],[100,100])
  with self.assertRaises(ValueError):record_splits([dict(distance=0,timestamp=0),dict(distance=100,timestamp=10),dict(distance=90,timestamp=20)])
if __name__=='__main__':unittest.main()
