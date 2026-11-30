import AsyncStorage, { subscribeStorage } from './syncedStorage';
import { AppState } from 'react-native';
import type foods from './foods.json';
import { getApiToken } from './api';
import { agentToken, xunjiServer } from './xunji';

export type Food = (typeof foods)[number] & { uniquekey?: string };
export type Entry = {
  id: string;
  meal: string;
  food: Food;
  grams: number;
  sync?: 'pending' | 'synced' | 'failed';
  attempts?: number;
  nextTry?: number;
  error?: string;
};
export type Diary = { custom: Food[]; days: Record<string, Entry[]> };
const key = 'mydaily.mealDiary.v1';
let writes = Promise.resolve();
const subscribers = new Set<(value: Diary) => void>();

export function subscribeDiary(fn: (value: Diary) => void) {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}
export async function loadDiary(): Promise<Diary> {
  await writes;
  return read();
}
async function read(): Promise<Diary> {
  const raw = await AsyncStorage.getItem(key);
  return raw ? JSON.parse(raw) : { custom: [], days: {} };
}
export function changeDiary(fn: (current: Diary) => Diary) {
  const change = writes.then(async () => {
    const next = fn(await read());
    await AsyncStorage.setItem(key, JSON.stringify(next));
    subscribers.forEach((sub) => sub(next));
  });
  writes = change.catch(() => {});
  return change;
}
subscribeStorage(keys => { if (keys.includes(key)) { void loadDiary().then(value => { subscribers.forEach(sub => sub(value)); schedule(1000); }).catch(() => {}); } });
let active = false;
let timer: ReturnType<typeof setTimeout> | undefined;
function schedule(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncMeals(), Math.max(0, delay));
}
export function startMealSync() {
  void syncMeals();
  const listener = AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncMeals();
  });
  return () => {
    listener.remove();
  };
}
async function send(day: string, e: Entry) {
  const base = await xunjiServer();
  const token = await agentToken();
  const owner = await getApiToken();
  if (!owner) throw new Error('请在设置中填写 MyDaily 访问口令');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const result = await fetch(base + '/api/xunji/food-log', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-API-Token': owner,
        Authorization: 'Bearer ' + token,
      },
      body: JSON.stringify({
        entry_id: e.id,
        day,
        meal: e.meal,
        grams: e.grams,
        name: e.food.name,
        kcal: e.food.kcal,
        fat: e.food.fat,
        carb: e.food.carb,
        protein: e.food.protein,
        uniquekey: e.food.uniquekey,
      }),
    });
    if (!result.ok) {
      const detail = await result.json().catch(() => ({}));
      throw new Error(
        typeof detail.detail === 'string' ? detail.detail : '训记同步失败',
      );
    }
    const resultData = await result.json();
    if (!resultData.record_id || resultData.dry_run !== false)
      throw new Error('未收到训记保存回执');
  } finally {
    clearTimeout(timeout);
  }
}

export async function syncMeals() {
  if (active) return;
  active = true;
  try {
    const diary = await loadDiary();
    let nearest = Infinity;
    let pending: { day: string; entry: Entry } | undefined;
    for (const [day, entries] of Object.entries(diary.days)) {
      for (const entry of entries) {
        if (entry.sync !== 'pending') continue;
        const due = entry.nextTry || 0;
        if (due < nearest) {
          nearest = due;
          pending = { day, entry };
        }
      }
    }
    if (!pending) return;
    if (nearest > Date.now()) {
      schedule(nearest - Date.now());
      return;
    }
    const { day, entry } = pending;
    let update: Partial<Entry> = {
      sync: 'synced',
      error: undefined,
      nextTry: undefined,
    };
    try {
      await send(day, entry);
    } catch (e) {
      const attempts = (entry.attempts || 0) + 1;
      update = {
        sync: attempts >= 5 ? 'failed' : 'pending',
        attempts,
        nextTry: Date.now() + Math.min(300000, 16000 * 2 ** (attempts - 1)),
        error: e instanceof Error ? e.message : '网络连接失败',
      };
    }
    await changeDiary((current) => ({
      ...current,
      days: {
        ...current.days,
        [day]: (current.days[day] || []).map((row) =>
          row.id === entry.id ? { ...row, ...update } : row,
        ),
      },
    }));
    schedule(16000);
  } catch {
    schedule(30000);
  } finally {
    active = false;
  }
}
