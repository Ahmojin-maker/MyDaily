import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import {
  DURABLE_KEYS,
  durable,
  expand,
  materialize,
  mergeRecords,
  storageKey,
  type RecordMap,
} from './cloudData';
const META = 'mydaily.sync.records.v1';
const DEVICE = 'mydaily.sync.device.v1';
let queue: Promise<unknown> = Promise.resolve();
let state: { device: string; records: RecordMap } | null = null;
let onWrite: (() => void) | undefined;
const listeners = new Set<(keys: string[]) => void>();
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const work = queue.then(fn);
  queue = work.catch(() => {});
  return work;
}
async function load() {
  if (state) return state;
  const device = (await AsyncStorage.getItem(DEVICE)) || randomUUID();
  const raw = await AsyncStorage.getItem(META);
  const records: RecordMap = raw ? JSON.parse(raw) : Object.create(null);
  for (const key of DURABLE_KEYS) {
    // A migrated domain must not recreate records already deleted on another device.
    if (Object.keys(records).some((id) => storageKey(id) === key)) continue;
    for (const [id, value] of Object.entries(
      expand(key, await AsyncStorage.getItem(key)),
    ))
      records[id] = { key: id, value, clock: 0, mutation: device };
  }
  await AsyncStorage.multiSet([
    [DEVICE, device],
    [META, JSON.stringify(records)],
  ]);
  state = { device, records };
  return state;
}
export function subscribeStorage(fn: (keys: string[]) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function setSyncScheduler(fn: (() => void) | undefined) {
  onWrite = fn;
}
function emit(keys: string[]) {
  for (const fn of listeners) fn(keys);
}
export async function syncSnapshot(incoming: RecordMap) {
  return exclusive(async () => {
    const current = await load();
    const records = mergeRecords(current.records, incoming);
    const keys = [
      ...new Set(
        Object.keys(records)
          .map(storageKey)
          .filter((key): key is string => key !== null),
      ),
    ];
    const updates: [string, string][] = [];
    const removed: string[] = [];
    const changed: string[] = [];
    for (const key of keys) {
      const previous = await AsyncStorage.getItem(key);
      const value = materialize(records, key, previous);
      if (value !== previous) {
        changed.push(key);
        if (value === null) removed.push(key);
        else updates.push([key, value]);
      }
    }
    await AsyncStorage.multiSet([...updates, [META, JSON.stringify(records)]]);
    if (removed.length) await AsyncStorage.multiRemove(removed);
    state = { ...current, records };
    if (changed.length) emit(changed);
    return { device: current.device, records };
  });
}
export async function getSyncSnapshot() {
  return exclusive(load);
}
export async function deletedSubscription(id: string) {
  const current = await exclusive(load);
  return (
    current.records['subscription:' + encodeURIComponent(id)]?.value === null
  );
}
async function save(key: string, value: string | null) {
  if (!durable(key)) {
    if (value === null) await AsyncStorage.removeItem(key);
    else await AsyncStorage.setItem(key, value);
    return;
  }
  await exclusive(async () => {
    const current = await load();
    const before = expand(key, await AsyncStorage.getItem(key));
    const after = expand(key, value);
    const records = { ...current.records };
    for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (before[id] === after[id]) continue;
      records[id] = {
        key: id,
        value: after[id] ?? null,
        clock: Math.max(Date.now(), (records[id]?.clock ?? 0) + 1),
        mutation: randomUUID(),
      };
    }
    const serialized = JSON.stringify(records);
    if (value === null) {
      await AsyncStorage.setItem(META, serialized);
      await AsyncStorage.removeItem(key);
    } else
      await AsyncStorage.multiSet([
        [key, value],
        [META, serialized],
      ]);
    state = { ...current, records };
  });
  onWrite?.();
}
export default {
  async getItem(key: string) {
    await queue;
    return AsyncStorage.getItem(key);
  },
  setItem: (key: string, value: string) => save(key, value),
  removeItem: (key: string) => save(key, null),
};
