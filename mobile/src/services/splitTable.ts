import type { GarminWorkoutSplit } from '../types';

type Metric = 'avg_hr' | 'cadence' | 'gct_ms';
const metrics: Metric[] = ['avg_hr', 'cadence', 'gct_ms'];

function bucket() {
  return { meters: 0, seconds: 0, missingTime: false,
    sums: { avg_hr: 0, cadence: 0, gct_ms: 0 },
    weights: { avg_hr: 0, cadence: 0, gct_ms: 0 } };
}

export function splitTableRows(laps: GarminWorkoutSplit[], kilometers: number) {
  const limit = Math.round(kilometers * 1000);
  if (!Number.isFinite(limit) || limit < 1) return [];
  const rows: (string | number | null)[][] = [];
  let group = bucket();
  function finish() {
    const pace = Math.round(group.seconds * 1000 / group.meters);
    const paceText = group.missingTime ? '—' : `${Math.floor(pace / 60)}:${String(pace % 60).padStart(2, '0')}`;
    rows.push([rows.length + 1, group.meters / 1000, paceText,
      ...metrics.map(key => group.weights[key] ? Math.round(group.sums[key] / group.weights[key]) : null)]);
    group = bucket();
  }
  for (const lap of laps) {
    const meters = Math.round(lap.distance_km * 1000);
    if (!Number.isFinite(meters) || meters <= 0) continue;
    let remaining = meters;
    while (remaining > 0) {
      const part = Math.min(remaining, limit - group.meters);
      // Only lap averages are available when a chosen boundary cuts through a lap.
      const seconds = lap.duration_sec * part / meters;
      group.meters += part;
      if (seconds > 0 && Number.isFinite(seconds)) {
        group.seconds += seconds;
        for (const key of metrics) {
          const value = lap[key];
          if (value != null && Number.isFinite(value)) {
            group.sums[key] += value * seconds;
            group.weights[key] += seconds;
          }
        }
      } else {
        group.missingTime = true;
      }
      remaining -= part;
      if (group.meters === limit) finish();
    }
  }
  if (group.meters) finish();
  return rows;
}
