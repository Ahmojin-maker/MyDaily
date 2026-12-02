import {
  garminCacheEpoch,
  readGarminCache,
  writeGarminCache,
  clearLocalGarminCache,
} from "./garminCache";
import AsyncStorage from "./syncedStorage";
import { Platform } from "react-native";
import type {
  AppleEventItem,
  AppleReminderItem,
  DailyBriefData,
  GarminDailyData,
  GarminRunningHubData,
  GarminStrengthHubData,
  ActivityCalendarData,
  GarminWorkoutDetail,
  VoiceNoteItem,
} from "../types";

const SERVER_URL_KEY = "mydaily_server_url_v1";
const API_TOKEN_KEY = "mydaily_api_token_v1";
const GARMIN_CACHE_PREFIX = "mydaily_garmin_cache_";
const BRIEF_CACHE_PREFIX = "mydaily_brief_cache_";
const RUNNING_HUB_CACHE_KEY = "mydaily_running_hub_cache_v1";

const ENV_TUNNEL_URL = (process.env.EXPO_PUBLIC_API_URL || "")
  .trim()
  .replace(/\/+$/, "");
const ENV_API_TOKEN = (process.env.EXPO_PUBLIC_API_TOKEN || "").trim();
export const CLOUD_RENDER_URL = "https://mydaily-backend.onrender.com";

export const DEFAULT_SERVER_URL = ENV_TUNNEL_URL || CLOUD_RENDER_URL;

export async function getServerUrl(): Promise<string> {
  try {
    const saved = (await AsyncStorage.getItem(SERVER_URL_KEY))
      ?.trim()
      .replace(/\/+$/, "");
    if (saved) {
      // Never overwrite a permanent cloud URL (e.g. .onrender.com) with temporary dev tunnel URLs
      const isTemporaryDevUrl =
        saved.includes(".trycloudflare.com") ||
        saved.startsWith("http://172.") ||
        saved.startsWith("http://192.168.") ||
        saved.startsWith("http://10.");
      if (ENV_TUNNEL_URL && isTemporaryDevUrl) {
        return ENV_TUNNEL_URL;
      }
      return saved;
    }
  } catch {}
  return DEFAULT_SERVER_URL;
}

export async function setServerUrl(url: string): Promise<string> {
  const cleaned = url.trim().replace(/\/+$/, "");
  await AsyncStorage.setItem(SERVER_URL_KEY, cleaned);
  return cleaned;
}

export async function getApiToken(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(API_TOKEN_KEY);
    if (saved !== null) {
      return saved.trim();
    }
  } catch {}
  return ENV_API_TOKEN;
}

export async function setApiToken(token: string): Promise<string> {
  const cleaned = token.trim();
  await AsyncStorage.setItem(API_TOKEN_KEY, cleaned);
  return cleaned;
}

async function buildAuthHeaders(
  extra: Record<string, string> = {},
  customToken?: string,
): Promise<Record<string, string>> {
  const token =
    customToken !== undefined ? customToken.trim() : await getApiToken();
  const headers: Record<string, string> = { ...extra };
  if (token) {
    headers["X-API-Token"] = token;
  }
  return headers;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 25000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function pingBackend(
  customUrl?: string,
  customToken?: string,
): Promise<{
  ok: boolean;
  server_time?: string;
  gemini_configured?: boolean;
  auth_required?: boolean;
  token_valid?: boolean;
  error?: string;
}> {
  const baseUrl = (customUrl || (await getServerUrl())).replace(/\/+$/, "");
  try {
    const headers = await buildAuthHeaders({}, customToken);
    const res = await fetchWithTimeout(
      `${baseUrl}/api/ping`,
      { headers },
      12000,
    );
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    return await res.json();
  } catch (err: any) {
    return { ok: false, error: err?.message || "无法连接到后端服务" };
  }
}

export async function fetchGarminDaily(
  dateStr: string,
  refresh = false,
): Promise<{
  data: GarminDailyData | null;
  offlineCached: boolean;
  error?: string;
}> {
  const epoch = garminCacheEpoch();
  const baseUrl = await getServerUrl();
  const cacheKey = `${GARMIN_CACHE_PREFIX}${dateStr}`;

  try {
    const headers = await buildAuthHeaders();
    const res = await fetchWithTimeout(
      `${baseUrl}/api/garmin/daily?date=${encodeURIComponent(dateStr)}&refresh=${refresh}`,
      { headers },
      30000,
    );
    if (res.status === 401) {
      throw new Error("访问口令不匹配，请在右上角「设置」核对云端访问口令");
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json: GarminDailyData = await res.json();
    await writeGarminCache(cacheKey, json, epoch);
    if (epoch !== garminCacheEpoch()) throw new Error("缓存已清理，请重新读取");
    return { data: json, offlineCached: false };
  } catch (err: any) {
    try {
      const localRaw = await AsyncStorage.getItem(cacheKey);
      if (localRaw) {
        return {
          data: JSON.parse(localRaw) as GarminDailyData,
          offlineCached: true,
          error: err?.message?.includes("口令")
            ? err.message
            : "离线模式：展示上次同步的佳明缓存",
        };
      }
    } catch {}
    return {
      data: null,
      offlineCached: false,
      error: err?.message || "未连上后端服务",
    };
  }
}

export async function fetchDailyBrief(
  dateStr: string,
  health: GarminDailyData | null,
  events: AppleEventItem[],
  reminders: AppleReminderItem[],
  force = false,
): Promise<DailyBriefData | null> {
  const epoch = garminCacheEpoch();
  const baseUrl = await getServerUrl();
  const cacheKey = `${BRIEF_CACHE_PREFIX}${dateStr}`;

  try {
    const headers = await buildAuthHeaders({
      "Content-Type": "application/json",
    });
    const res = await fetchWithTimeout(
      `${baseUrl}/api/ai/daily-brief`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          date: dateStr,
          health,
          events: events.map((e) => ({
            id: e.id,
            title: e.title,
            start: e.start,
            end: e.end,
            all_day: e.all_day,
            location: e.location,
            calendar_title: e.calendar_title,
          })),
          reminders: reminders.map((r) => ({
            id: r.id,
            title: r.title,
            due_date: r.due_date,
            completed: r.completed,
            priority: r.priority,
            notes: r.notes,
            list_title: r.list_title,
          })),
          force,
        }),
      },
      30000,
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const brief: DailyBriefData = await res.json();
    await writeGarminCache(cacheKey, brief, epoch);
    if (epoch !== garminCacheEpoch()) return null;
    return brief;
  } catch {
    try {
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) return JSON.parse(cached) as DailyBriefData;
    } catch {}
    return null;
  }
}

export async function fetchVoiceNotes(
  dateStr: string,
): Promise<VoiceNoteItem[]> {
  const baseUrl = await getServerUrl();
  try {
    const headers = await buildAuthHeaders();
    const res = await fetchWithTimeout(
      `${baseUrl}/api/voice-notes?date=${encodeURIComponent(dateStr)}`,
      { headers },
      12000,
    );
    if (!res.ok) return [];
    const data = await res.json();
    return data.notes || [];
  } catch {
    return [];
  }
}

export async function uploadVoiceNote(
  fileUri: string,
  fileName: string,
  mimeType: string,
  durationSeconds: number,
  dateStr: string,
): Promise<VoiceNoteItem> {
  const baseUrl = await getServerUrl();
  const headers = await buildAuthHeaders();
  const form = new FormData();

  if (Platform.OS === "web") {
    const blobRes = await fetch(fileUri);
    const blob = await blobRes.blob();
    form.append("audio", blob, fileName);
  } else {
    form.append("audio", {
      uri: fileUri,
      name: fileName,
      type: mimeType,
    } as any);
  }
  form.append("duration_seconds", String(durationSeconds || 0));
  form.append("date", dateStr);

  const res = await fetchWithTimeout(
    `${baseUrl}/api/voice-notes`,
    {
      method: "POST",
      headers,
      body: form,
    },
    45000,
  );
  if (!res.ok) {
    const errTxt = await res.text();
    throw new Error(errTxt || `上传失败 HTTP ${res.status}`);
  }
  return await res.json();
}

export async function reanalyzeVoiceNote(
  noteId: string,
  dateStr: string,
): Promise<VoiceNoteItem> {
  const baseUrl = await getServerUrl();
  const headers = await buildAuthHeaders();
  const res = await fetchWithTimeout(
    `${baseUrl}/api/voice-notes/${encodeURIComponent(noteId)}/reanalyze?date=${encodeURIComponent(dateStr)}`,
    { method: "POST", headers },
    40000,
  );
  if (!res.ok) {
    throw new Error(`重新解析失败 HTTP ${res.status}`);
  }
  return await res.json();
}

export async function deleteVoiceNote(
  noteId: string,
  dateStr: string,
): Promise<void> {
  const baseUrl = await getServerUrl();
  const headers = await buildAuthHeaders();
  await fetchWithTimeout(
    `${baseUrl}/api/voice-notes/${encodeURIComponent(noteId)}?date=${encodeURIComponent(dateStr)}`,
    { method: "DELETE", headers },
    10000,
  );
}

export async function logWeightToGarmin(weightKg: number): Promise<void> {
  const baseUrl = await getServerUrl();
  const headers = await buildAuthHeaders({
    "Content-Type": "application/json",
  });
  const res = await fetchWithTimeout(
    `${baseUrl}/api/garmin/weight`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ weight_kg: weightKg }),
    },
    20000,
  );
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(txt || `记录体重失败 HTTP ${res.status}`);
  }
}

export async function logHydrationToGarmin(
  amountMl: number,
  dateStr?: string,
): Promise<void> {
  const baseUrl = await getServerUrl();
  const headers = await buildAuthHeaders({
    "Content-Type": "application/json",
  });
  const res = await fetchWithTimeout(
    `${baseUrl}/api/garmin/hydration`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ amount_ml: amountMl, date: dateStr }),
    },
    20000,
  );
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(txt || `记录饮水失败 HTTP ${res.status}`);
  }
}

export async function fetchRunRoute(id: string) {
  const base = await getServerUrl();
  const res = await fetchWithTimeout(
    `${base}/api/garmin/run-route/${encodeURIComponent(id)}`,
    { headers: await buildAuthHeaders() },
  );
  if (!res.ok) throw new Error("轨迹加载失败");
  return (await res.json()) as { latitude: number; longitude: number }[];
}

export async function fetchWorkoutDetail(
  activityId: string,
): Promise<GarminWorkoutDetail> {
  const baseUrl = await getServerUrl();
  const headers = await buildAuthHeaders();
  const res = await fetchWithTimeout(
    `${baseUrl}/api/garmin/activity/${encodeURIComponent(activityId)}`,
    { headers },
    30000,
  );
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(txt || `加载运动详情失败 HTTP ${res.status}`);
  }
  return await res.json();
}

export async function fetchGarminRunningHub(
  refresh = false,
  sport: "running" | "cycling" = "running",
  onCached?: (data: GarminRunningHubData) => void,
): Promise<{
  data: GarminRunningHubData | null;
  offlineCached: boolean;
  error?: string;
}> {
  const epoch = garminCacheEpoch();
  const cacheKey =
    sport === "running"
      ? RUNNING_HUB_CACHE_KEY
      : "mydaily_cycling_hub_cache_v1";
  const cached = await readGarminCache<GarminRunningHubData>(cacheKey);
  if (cached && epoch === garminCacheEpoch()) onCached?.(cached);
  const label = sport === "running" ? "跑步" : "骑行";
  const baseUrl = await getServerUrl();
  try {
    const headers = await buildAuthHeaders();
    const res = await fetchWithTimeout(
      `${baseUrl}/api/garmin/${sport}-hub?refresh=${refresh}`,
      { headers },
      45000,
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const json: GarminRunningHubData = await res.json();
    await writeGarminCache(cacheKey, json, epoch);
    if (epoch !== garminCacheEpoch()) throw new Error("缓存已清理，请重新读取");
    return { data: json, offlineCached: false };
  } catch (err: any) {
    try {
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) {
        return {
          data: JSON.parse(cached) as GarminRunningHubData,
          offlineCached: true,
          error: `离线模式：展示上次同步的${label}足迹缓存`,
        };
      }
    } catch {}
    return {
      data: null,
      offlineCached: false,
      error: err?.message || `无法拉取${label}汇总数据`,
    };
  }
}

export async function scanFoodLabel(
  image: string,
): Promise<{
  name: string;
  kcal: string;
  fat: string;
  carb: string;
  protein: string;
}> {
  if (image.length > 8_000_000)
    throw new Error("照片太大，请裁切至营养成分表后重试");
  const res = await fetchWithTimeout(
    (await getServerUrl()) + "/api/nutrition/scan",
    {
      method: "POST",
      headers: await buildAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ image }),
    },
    60000,
  );
  const result = await res.json();
  if (!res.ok)
    throw new Error(
      typeof result.detail === "string"
        ? result.detail
        : "服务暂不可用，请手动填写",
    );
  return result;
}

export async function fetchGarminStrengthHub(
  refresh = false,
  onCached?: (data: GarminStrengthHubData) => void,
): Promise<{ data: GarminStrengthHubData; offline: boolean }> {
  const epoch = garminCacheEpoch();
  const key = "mydaily_strength_hub_v4";
  const cached = await readGarminCache<GarminStrengthHubData>(key);
  if (cached && epoch === garminCacheEpoch()) onCached?.(cached);
  try {
    const res = await fetchWithTimeout(
      (await getServerUrl()) + "/api/garmin/strength-hub?refresh=" + refresh,
      { headers: await buildAuthHeaders() },
      45000,
    );
    if (!res.ok) throw new Error("无法读取佳明力量训练，请检查连接");
    const data: GarminStrengthHubData = await res.json();
    await writeGarminCache(key, data, epoch);
    if (epoch !== garminCacheEpoch()) throw new Error("缓存已清理，请重新读取");
    return { data, offline: false };
  } catch (e) {
    const cached = await AsyncStorage.getItem(key);
    if (cached) return { data: JSON.parse(cached), offline: true };
    throw e;
  }
}

export async function fetchActivityCalendar(
  month: string,
  refresh = false,
  onCached?: (data: ActivityCalendarData) => void,
): Promise<{ data: ActivityCalendarData; offline: boolean }> {
  const epoch = garminCacheEpoch();
  const key = "mydaily_calendar_" + month;
  const saved = await readGarminCache<ActivityCalendarData>(key);
  if (saved && epoch === garminCacheEpoch()) onCached?.(saved);
  try {
    const res = await fetchWithTimeout(
      (await getServerUrl()) +
        "/api/garmin/calendar?month=" +
        encodeURIComponent(month) +
        "&refresh=" +
        refresh,
      { headers: await buildAuthHeaders() },
      60000,
    );
    if (!res.ok) throw new Error("运动日历加载失败，请重试");
    const data: ActivityCalendarData = await res.json();
    await writeGarminCache(key, data, epoch);
    if (epoch !== garminCacheEpoch()) throw new Error("缓存已清理，请重新读取");
    return { data, offline: false };
  } catch (e) {
    const cached = await AsyncStorage.getItem(key);
    if (cached) return { data: JSON.parse(cached), offline: true };
    throw e;
  }
}

export async function readStartupCache(date: string) {
  const [health, brief, subs] = await Promise.all([
    readGarminCache<GarminDailyData>(GARMIN_CACHE_PREFIX + date),
    readGarminCache<DailyBriefData>(BRIEF_CACHE_PREFIX + date),
    AsyncStorage.getItem("mydaily_subscriptions_v1"),
  ]);
  return {
    health,
    brief,
    subscriptions: subs
      ? (JSON.parse(subs) as import("../types").SubscriptionItem[])
      : [],
  };
}
export async function resetGarminCache() {
  const response = await fetchWithTimeout(
    (await getServerUrl()) + "/api/garmin/cache/reset",
    { method: "POST", headers: await buildAuthHeaders() },
    120000,
  );
  if (!response.ok)
    throw new Error(
      `清理未完成（HTTP ${response.status}），请确认后端版本及连接后重试`,
    );
  const result = await response.json();
  if (result.ok !== true) throw new Error("后端未确认缓存清理");
  const removed = await clearLocalGarminCache();
  return { removed, serverRemoved: result.removed };
}
