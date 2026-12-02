import { useEffect, useState } from "react";
import storage, { subscribeStorage } from "./syncedStorage";
import {
  RUNNING_PLAN_KEY,
  parseRunningPlan,
  type RunningPlan,
} from "./runningPlan";
const listeners = new Set<() => void>();
let queue: Promise<unknown> = Promise.resolve();
export function updateRunningPlan(
  fn: (current: RunningPlan | null) => RunningPlan | null,
) {
  const work = queue.then(async () => {
    const raw = await storage.getItem(RUNNING_PLAN_KEY);
    const next = fn(raw ? parseRunningPlan(raw) : null);
    if (next)
      await storage.setItem(
        RUNNING_PLAN_KEY,
        JSON.stringify(parseRunningPlan(JSON.stringify(next))),
      );
    else await storage.removeItem(RUNNING_PLAN_KEY);
    for (const notify of listeners) notify();
  });
  queue = work.catch(() => {});
  return work;
}
export function useRunningPlan() {
  const [plan, setPlan] = useState<RunningPlan | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    let revision = 0;
    const read = () => {
      const n = ++revision;
      storage
        .getItem(RUNNING_PLAN_KEY)
        .then((raw) => {
          if (live && n === revision) {
            setPlan(raw ? parseRunningPlan(raw) : null);
            setError("");
          }
        })
        .catch((e) => {
          if (live) setError(String(e.message || e));
        });
    };
    listeners.add(read);
    const stop = subscribeStorage((keys) => {
      if (keys.includes(RUNNING_PLAN_KEY)) read();
    });
    read();
    return () => {
      live = false;
      listeners.delete(read);
      stop();
    };
  }, []);
  return { plan, error };
}
