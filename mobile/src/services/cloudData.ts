import { RUNNING_PLAN_KEY, parseRunningPlan } from "./runningPlan";
import { BIKE_ACCESSORIES_KEY, parseBikeAccessories } from "./bikeAccessories";
import { CIGARETTES_KEY, parseCigarettes } from "./cigarettes";
import { parseGearPrices, GEAR_PRICES_KEY } from "./gearPricing";
export const DURABLE_KEYS = [
  RUNNING_PLAN_KEY,
  GEAR_PRICES_KEY,
  BIKE_ACCESSORIES_KEY,
  CIGARETTES_KEY,
  "mydaily.hiddenReminderListIds",
  "mydaily.hiddenFocusReminderListIds",
  "mydaily.gearPreferences.running",
  "mydaily.gearPreferences.cycling",
  "runnerAvatar",
  "mydaily_server_url_v1",
  "mydaily_api_token_v1",
  "mydaily.mealDiary.v1",
  "mydaily.nutritionPreferences.v1",
  "mydaily.strengthDisplay.muscles",
  "mydaily.strengthDisplay.records",
  "mydaily_subscriptions_v1",
] as const;
export type SyncRecord = {
  key: string;
  value: string | null;
  clock: number;
  mutation: string;
};
export type RecordMap = Record<string, SyncRecord>;
export type Snapshot = {
  format: "MyDailySync";
  version: 1;
  records: RecordMap;
};
export const MEALS_KEY = "mydaily.mealDiary.v1";
export const SUBS_KEY = "mydaily_subscriptions_v1";
export function durable(key: string) {
  return (DURABLE_KEYS as readonly string[]).includes(key);
}
function rows(value: unknown): { id: string; [key: string]: unknown }[] {
  if (
    !Array.isArray(value) ||
    value.some((row) => !row || typeof row.id !== "string" || !row.id)
  )
    throw new Error("本机数据格式有误，未进行覆盖");
  return value;
}
export function expand(
  key: string,
  raw: string | null,
): Record<string, string> {
  if (raw === null) return {};
  const result: Record<string, string> = Object.create(null);
  if (key === MEALS_KEY) {
    const diary = JSON.parse(raw);
    for (const food of rows(diary.custom))
      result["food:" + encodeURIComponent(food.id)] = JSON.stringify(food);
    if (
      !diary.days ||
      typeof diary.days !== "object" ||
      Array.isArray(diary.days)
    )
      throw new Error("饮食数据格式有误");
    for (const [day, entries] of Object.entries(diary.days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("饮食日期有误");
      for (const entry of rows(entries))
        result[`meal:${day}:${encodeURIComponent(entry.id)}`] =
          JSON.stringify(entry);
    }
  } else if (key === SUBS_KEY) {
    for (const row of rows(JSON.parse(raw))) {
      const copy = { ...row };
      delete copy.icloudReminderId;
      result["subscription:" + encodeURIComponent(row.id)] =
        JSON.stringify(copy);
    }
  } else if (durable(key)) result["setting:" + key] = raw;
  return result;
}
export function storageKey(recordKey: string): string | null {
  if (
    /^food:[^:]+$/.test(recordKey) ||
    /^meal:\d{4}-\d{2}-\d{2}:[^:]+$/.test(recordKey)
  )
    return MEALS_KEY;
  if (/^subscription:[^:]+$/.test(recordKey)) return SUBS_KEY;
  if (
    recordKey.startsWith("setting:") &&
    durable(recordKey.slice(8)) &&
    ![MEALS_KEY, SUBS_KEY].includes(recordKey.slice(8))
  )
    return recordKey.slice(8);
  return null;
}
export function materialize(
  records: RecordMap,
  key: string,
  previous: string | null,
): string | null {
  if (key !== MEALS_KEY && key !== SUBS_KEY)
    return records["setting:" + key]?.value ?? null;
  const live = Object.values(records).filter(
    (row) => storageKey(row.key) === key && row.value !== null,
  );
  if (key === SUBS_KEY) {
    const old = previous ? rows(JSON.parse(previous)) : [];
    return JSON.stringify(
      live
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((row) => {
          const item = JSON.parse(row.value!);
          const local = old.find((oldRow) => oldRow.id === item.id);
          return { ...item, icloudReminderId: local?.icloudReminderId ?? null };
        }),
    );
  }
  const custom: unknown[] = [];
  const days: Record<string, unknown[]> = Object.create(null);
  for (const row of live.sort((a, b) => a.key.localeCompare(b.key))) {
    const value = JSON.parse(row.value!);
    if (row.key.startsWith("food:")) custom.push(value);
    else {
      const day = row.key.split(":")[1];
      (days[day] ??= []).push(value);
    }
  }
  return JSON.stringify({ custom, days });
}
export function mergeRecords(...maps: RecordMap[]): RecordMap {
  const result: RecordMap = Object.create(null);
  for (const map of maps)
    for (const row of Object.values(map)) {
      const old = result[row.key];
      if (
        !old ||
        row.clock > old.clock ||
        (row.clock === old.clock && row.mutation > old.mutation)
      )
        result[row.key] = row;
    }
  return result;
}
export function parseSnapshot(raw: string): Snapshot {
  const data = JSON.parse(raw);
  if (
    data?.format !== "MyDailySync" ||
    data.version !== 1 ||
    !data.records ||
    typeof data.records !== "object" ||
    Array.isArray(data.records)
  )
    throw new Error("同步文件格式不支持，未覆盖本机数据");
  for (const [key, row] of Object.entries(data.records) as [
    string,
    SyncRecord,
  ][]) {
    if (
      !row ||
      row.key !== key ||
      !storageKey(key) ||
      !Number.isSafeInteger(row.clock) ||
      row.clock < 0 ||
      typeof row.mutation !== "string" ||
      (row.value !== null && typeof row.value !== "string")
    )
      throw new Error("同步文件损坏，未覆盖本机数据");
    if (row.value !== null) {
      const parent = storageKey(key)!;
      if (parent === MEALS_KEY || parent === SUBS_KEY) {
        const item = JSON.parse(row.value);
        if (
          !item ||
          typeof item.id !== "string" ||
          encodeURIComponent(item.id) !== key.split(":").at(-1)
        )
          throw new Error("同步记录标识不匹配");
        if (
          key.startsWith("meal:") &&
          (!item.food || !Number.isFinite(item.grams))
        )
          throw new Error("饮食记录格式不支持");
      } else if (parent.startsWith("mydaily.strengthDisplay.")) {
        const p = JSON.parse(row.value);
        if (
          typeof p?.expanded !== "boolean" ||
          !Array.isArray(p.pinned) ||
          p.pinned.some((id: unknown) => typeof id !== "string")
        )
          throw new Error("健身显示设置格式错误");
      } else if (parent === "mydaily.nutritionPreferences.v1") {
        const prefs = JSON.parse(row.value);
        if (
          !prefs ||
          !prefs.goals ||
          !prefs.water ||
          Array.isArray(prefs.goals) ||
          Array.isArray(prefs.water) ||
          Object.entries(prefs.goals).some(
            ([k, v]) =>
              !["kcal", "protein", "carb", "fat", "water"].includes(k) ||
              typeof v !== "number" ||
              !Number.isFinite(v) ||
              v <= 0 ||
              v > 100000,
          ) ||
          Object.entries(prefs.water).some(
            ([day, v]) =>
              !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
              typeof v !== "number" ||
              !Number.isFinite(v) ||
              v < 0 ||
              v > 100000,
          )
        )
          throw new Error("营养目标或饮水数据格式错误");
      } else if (parent === RUNNING_PLAN_KEY) {
        parseRunningPlan(row.value);
      } else if (parent === CIGARETTES_KEY) {
        parseCigarettes(row.value);
      } else if (parent === BIKE_ACCESSORIES_KEY) {
        parseBikeAccessories(row.value);
      } else if (parent === GEAR_PRICES_KEY) {
        parseGearPrices(row.value);
      } else if (parent.includes("gearPreferences")) {
        const prefs = JSON.parse(row.value);
        if (!Array.isArray(prefs?.hidden) || !Array.isArray(prefs?.order))
          throw new Error("装备设置格式错误");
      } else if (
        parent.includes("ReminderListIds") &&
        (!Array.isArray(JSON.parse(row.value)) ||
          JSON.parse(row.value).some((id: unknown) => typeof id !== "string"))
      )
        throw new Error("待办设置格式错误");
      else if (
        parent === "runnerAvatar" &&
        !/^(data:image\/|https?:\/\/)/.test(row.value)
      )
        throw new Error("头像必须包含可跨设备读取的图片");
    }
  }
  return data;
}
