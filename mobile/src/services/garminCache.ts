import Storage from "@react-native-async-storage/async-storage";
let epoch = 0;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
const activityKey = (key: string) =>
  key === "mydaily_running_hub_cache_v1" ||
  key === "mydaily_cycling_hub_cache_v1" ||
  key.startsWith("mydaily_strength_hub_") ||
  key.startsWith("mydaily_calendar_") ||
  key.startsWith("mydaily_garmin_cache_") ||
  key.startsWith("mydaily_brief_cache_");
export const garminCacheEpoch = () => epoch;
export function subscribeGarminReset(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export async function readGarminCache<T>(key: string): Promise<T | null> {
  const version = epoch;
  await queue;
  try {
    const raw = await Storage.getItem(key);
    return version === epoch && raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
export function writeGarminCache(key: string, value: unknown, version: number) {
  const job = queue.then(async () => {
    if (version === epoch) await Storage.setItem(key, JSON.stringify(value));
  });
  queue = job.catch(() => {});
  return job;
}
export function clearLocalGarminCache() {
  epoch++;
  listeners.forEach((fn) => fn());
  const job = queue.then(async () => {
    const keys = (await Storage.getAllKeys()).filter(activityKey);
    if (keys.length) await Storage.multiRemove(keys);
    return keys.length;
  });
  queue = job.catch(() => {});
  return job;
}
