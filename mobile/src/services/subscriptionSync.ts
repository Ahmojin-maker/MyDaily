import AsyncStorage, { deletedSubscription } from './syncedStorage';
import { Platform } from 'react-native';
import * as Calendar from 'expo-calendar/legacy';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type {
  BillingCycle,
  SubscriptionCategory,
  SubscriptionCurrency,
  SubscriptionItem,
} from '../types';

const LOCAL_SUBS_KEY = 'mydaily_subscriptions_v1';
export const ICLOUD_SUB_LIST_TITLE = 'MyDaily 订阅管家';
const SUB_META_PREFIX = '<!--MYDAILY_SUB:';
const SUB_META_SUFFIX = '-->';

export const CATEGORY_META: Record<
  SubscriptionCategory,
  { label: string; icon: string; color: string; bg: string }
> = {
  cloud: { label: '云储存', icon: 'cloud', color: '#0284C7', bg: '#E0F2FE' },
  ai: { label: 'AI订阅', icon: 'sparkles', color: '#7C3AED', bg: '#F3E8FF' },
  learning: { label: '学习成长', icon: 'book', color: '#059669', bg: '#ECFDF5' },
  social: { label: '社交会员', icon: 'chatbubbles', color: '#D97706', bg: '#FEF3C7' },
  music_video: { label: '音乐影视', icon: 'musical-notes', color: '#DB2777', bg: '#FCE7F3' },
  fitness: { label: '运动健康', icon: 'barbell', color: '#10B981', bg: '#D1FAE5' },
  other: { label: '其他服务', icon: 'cube', color: '#475569', bg: '#F1F5F9' },
};

export const CYCLE_META: Record<BillingCycle, { label: string; monthlyFactor: number }> = {
  weekly: { label: '每周', monthlyFactor: 52 / 12 },
  monthly: { label: '每月', monthlyFactor: 1 },
  quarterly: { label: '每季度', monthlyFactor: 1 / 3 },
  semiannual: { label: '每半年', monthlyFactor: 1 / 6 },
  yearly: { label: '每年', monthlyFactor: 1 / 12 },
};

export const CURRENCY_META: Record<SubscriptionCurrency, { symbol: string; toCny: number }> = {
  CNY: { symbol: '¥', toCny: 1 },
  USD: { symbol: '$', toCny: 7.25 },
  HKD: { symbol: 'HK$', toCny: 0.93 },
  JPY: { symbol: 'JP¥', toCny: 0.048 },
};

function addMonthsClamped(year: number, month0: number, day: number, addMonths: number): Date {
  const totalMonths = year * 12 + month0 + addMonths;
  const ny = Math.floor(totalMonths / 12);
  const nm = totalMonths % 12;
  const maxDay = new Date(ny, nm + 1, 0).getDate();
  return new Date(ny, nm, Math.min(day, maxDay), 9, 30, 0, 0);
}

export function computeNextBilling(startDateStr: string, cycle: BillingCycle): {
  nextDate: Date;
  nextDateStr: string;
  daysRemaining: number;
} {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  const parts = startDateStr.split('-').map(Number);
  const sy = parts[0] || todayStart.getFullYear();
  const sm = (parts[1] || 1) - 1;
  const sd = parts[2] || 1;

  let candidate = new Date(sy, sm, sd, 9, 30, 0, 0);
  if (Number.isNaN(candidate.getTime())) {
    candidate = new Date(todayStart.getFullYear(), todayStart.getMonth(), todayStart.getDate(), 9, 30, 0);
  }

  if (cycle === 'weekly') {
    while (candidate.getTime() < todayStart.getTime()) {
      candidate = new Date(candidate.getTime() + 7 * 86400 * 1000);
    }
  } else {
    const stepMonths =
      cycle === 'monthly'
        ? 1
        : cycle === 'quarterly'
        ? 3
        : cycle === 'semiannual'
        ? 6
        : 12;
    let stepCount = 0;
    while (candidate.getTime() < todayStart.getTime() && stepCount < 600) {
      stepCount += stepMonths;
      candidate = addMonthsClamped(sy, sm, sd, stepCount);
    }
  }

  const y = candidate.getFullYear();
  const m = String(candidate.getMonth() + 1).padStart(2, '0');
  const d = String(candidate.getDate()).padStart(2, '0');
  const nextMidnight = new Date(y, candidate.getMonth(), candidate.getDate(), 0, 0, 0, 0);
  const daysRemaining = Math.round((nextMidnight.getTime() - todayStart.getTime()) / 86400000);

  return {
    nextDate: candidate,
    nextDateStr: `${y}-${m}-${d}`,
    daysRemaining,
  };
}

export function toMonthlyCny(item: SubscriptionItem): number {
  const cnyAmount = item.price * (CURRENCY_META[item.currency]?.toCny || 1);
  return cnyAmount * (CYCLE_META[item.cycle]?.monthlyFactor || 1);
}

async function getOrCreateICloudSubList(): Promise<Calendar.Calendar | null> {
  if (Platform.OS !== 'ios') return null;
  const perm = await Calendar.requestRemindersPermissionsAsync();
  if (!perm.granted) return null;

  const remCals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.REMINDER);
  const existing = remCals.find((c) => c.title === ICLOUD_SUB_LIST_TITLE && c.allowsModifications);
  if (existing) return existing;

  const sources = await Calendar.getSourcesAsync();
  const icloudSource =
    sources.find(
      (s) =>
        s.name?.toLowerCase() === 'icloud' ||
        (s.type === Calendar.SourceType.CALDAV && s.name?.toLowerCase().includes('icloud'))
    ) ||
    remCals.find((c) => c.source?.type === Calendar.SourceType.CALDAV)?.source ||
    remCals[0]?.source;

  if (!icloudSource) return null;

  const createdId = await Calendar.createCalendarAsync({
    title: ICLOUD_SUB_LIST_TITLE,
    name: ICLOUD_SUB_LIST_TITLE,
    color: '#4F46E5',
    entityType: Calendar.EntityTypes.REMINDER,
    sourceId: icloudSource.id,
    source: icloudSource,
    allowsModifications: true,
    allowedAvailabilities: [],
  });

  const refreshed = await Calendar.getCalendarsAsync(Calendar.EntityTypes.REMINDER);
  return (
    refreshed.find((c) => c.id === createdId) || {
      id: createdId,
      title: ICLOUD_SUB_LIST_TITLE,
      color: '#4F46E5',
      entityType: Calendar.EntityTypes.REMINDER,
      sourceId: icloudSource.id,
      source: icloudSource,
      allowsModifications: true,
      allowedAvailabilities: [],
    }
  );
}

function serializeSubNotes(item: SubscriptionItem): string {
  const meta = {
    id: item.id,
    name: item.name,
    price: item.price,
    currency: item.currency,
    cycle: item.cycle,
    startDate: item.startDate,
    remindDaysBefore: item.remindDaysBefore,
    category: item.category,
    notes: item.notes || '',
  };
  const humanLine = `分类：${CATEGORY_META[item.category]?.label || '其他'} · 周期：${
    CYCLE_META[item.cycle]?.label || ''
  } · 提前 ${item.remindDaysBefore} 天提醒${item.notes ? `\n备注：${item.notes}` : ''}`;
  return `${humanLine}\n${SUB_META_PREFIX}${JSON.stringify(meta)}${SUB_META_SUFFIX}`;
}

function parseSubFromNotes(notes: string | undefined | null): SubscriptionItem | null {
  if (!notes) return null;
  const startIdx = notes.indexOf(SUB_META_PREFIX);
  const endIdx = notes.indexOf(SUB_META_SUFFIX);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null;
  try {
    const rawJson = notes.slice(startIdx + SUB_META_PREFIX.length, endIdx);
    const parsed = JSON.parse(rawJson);
    if (!parsed || !parsed.name) return null;
    return {
      id: String(parsed.id || `sub_${Date.now()}`),
      name: String(parsed.name),
      price: Number(parsed.price) || 0,
      currency: (parsed.currency as SubscriptionCurrency) || 'CNY',
      cycle: (parsed.cycle as BillingCycle) || 'monthly',
      startDate: String(parsed.startDate || '2026-01-01'),
      remindDaysBefore: Number(parsed.remindDaysBefore ?? 3),
      category: (parsed.category as SubscriptionCategory) || 'other',
      notes: parsed.notes || '',
    };
  } catch {
    return null;
  }
}

async function upsertSingleSubToICloud(
  cal: Calendar.Calendar,
  item: SubscriptionItem
): Promise<string | null> {
  const { nextDate } = computeNextBilling(item.startDate, item.cycle);
  const sym = CURRENCY_META[item.currency]?.symbol || '¥';
  const cycLbl = CYCLE_META[item.cycle]?.label || '';
  const remTitle = `💳 ${item.name} 续费 (${sym}${item.price}/${cycLbl})`;
  const remNotes = serializeSubNotes(item);
  const offsetMinutes = -Math.max(0, item.remindDaysBefore) * 24 * 60;

  if (item.icloudReminderId) {
    try {
      const existingRem = await Calendar.getReminderAsync(item.icloudReminderId);
      await Calendar.updateReminderAsync(item.icloudReminderId, {
        title: remTitle,
        location: existingRem.location,
        dueDate: nextDate,
        notes: remNotes,
        completed: false,
        alarms: [{ relativeOffset: offsetMinutes }],
      });
      return item.icloudReminderId;
    } catch {
      // Reminder was deleted externally in iOS Reminders; recreate cleanly below
    }
  }

  const createdId = await Calendar.createReminderAsync(cal.id, {
    title: remTitle,
    dueDate: nextDate,
    notes: remNotes,
    completed: false,
    alarms: [{ relativeOffset: offsetMinutes }],
  });
  return createdId || null;
}

export async function loadAndSyncSubscriptions(): Promise<{
  items: SubscriptionItem[];
  icloudSynced: boolean;
}> {
  let localItems: SubscriptionItem[] = [];
  try {
    const raw = await AsyncStorage.getItem(LOCAL_SUBS_KEY);
    if (raw) {
      localItems = JSON.parse(raw);
    }
  } catch {}

  if (Platform.OS !== 'ios') {
    return { items: localItems, icloudSynced: false };
  }

  try {
    const cal = await getOrCreateICloudSubList();
    if (!cal) {
      return { items: localItems, icloudSynced: false };
    }

    const icloudReminders = await Calendar.getRemindersAsync([cal.id], null, null, null);
    const cloudMap = new Map<string, SubscriptionItem>();

    for (const rem of icloudReminders) {
      if (rem.completed) continue;
      const parsed = parseSubFromNotes(rem.notes);
      if (parsed && !(await deletedSubscription(parsed.id))) {
        parsed.icloudReminderId = rem.id || null;
        cloudMap.set(parsed.id, parsed);
      }
    }

    // Merge: if device reinstalled (local empty, iCloud has records), restore from iCloud!
    const mergedMap = new Map<string, SubscriptionItem>();
    for (const cItem of cloudMap.values()) {
      mergedMap.set(cItem.id, cItem);
    }
    for (const lItem of localItems) {
      const cloudMatch = cloudMap.get(lItem.id);
      mergedMap.set(lItem.id, {
        ...lItem,
        icloudReminderId: lItem.icloudReminderId || cloudMatch?.icloudReminderId || null,
      });
    }

    const finalItems: SubscriptionItem[] = [];
    for (const item of mergedMap.values()) {
      // Ensure every subscription is pushed & renewal dueDate/alarm refreshed in iCloud
      const remId = await upsertSingleSubToICloud(cal, item);
      finalItems.push({ ...item, icloudReminderId: remId });
    }

    await AsyncStorage.setItem(LOCAL_SUBS_KEY, JSON.stringify(finalItems));
    return {
      items: finalItems,
      icloudSynced: Boolean(
        cal.source?.name?.toLowerCase().includes('icloud') ||
          cal.source?.type === Calendar.SourceType.CALDAV
      ),
    };
  } catch (err) {
    console.warn('iCloud subscription sync warning:', err);
    return { items: localItems, icloudSynced: false };
  }
}

export async function saveSubscriptionItem(
  item: SubscriptionItem,
  currentList: SubscriptionItem[]
): Promise<{ items: SubscriptionItem[]; icloudSynced: boolean }> {
  let updatedItem = { ...item };
  let icloudSynced = false;

  if (Platform.OS === 'ios') {
    try {
      const cal = await getOrCreateICloudSubList();
      if (cal) {
        const remId = await upsertSingleSubToICloud(cal, updatedItem);
        updatedItem.icloudReminderId = remId;
        icloudSynced = true;
      }
    } catch (err) {
      console.warn('Save subscription to iCloud warning:', err);
    }
  }

  const exists = currentList.some((s) => s.id === updatedItem.id);
  const nextList = exists
    ? currentList.map((s) => (s.id === updatedItem.id ? updatedItem : s))
    : [updatedItem, ...currentList];

  await AsyncStorage.setItem(LOCAL_SUBS_KEY, JSON.stringify(nextList));
  return { items: nextList, icloudSynced };
}

export async function removeSubscriptionItem(
  subId: string,
  currentList: SubscriptionItem[]
): Promise<SubscriptionItem[]> {
  const target = currentList.find((s) => s.id === subId);
  if (Platform.OS === 'ios' && target?.icloudReminderId) {
    try {
      await Calendar.deleteReminderAsync(target.icloudReminderId);
    } catch {}
  }
  const nextList = currentList.filter((s) => s.id !== subId);
  await AsyncStorage.setItem(LOCAL_SUBS_KEY, JSON.stringify(nextList));
  return nextList;
}

export async function exportSubscriptionsToICloudDrive(items: SubscriptionItem[]): Promise<void> {
  const payload = JSON.stringify(
    {
      app: 'MyDaily Subfolio',
      exportedAt: new Date().toISOString(),
      subscriptions: items,
    },
    null,
    2
  );

  if (Platform.OS === 'web') {
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MyDaily_Subscriptions_iCloud.json';
    a.click();
    return;
  }

  const outFile = new File(Paths.cache, 'MyDaily_Subscriptions_iCloud.json');
  outFile.writeSync(payload);
  await Sharing.shareAsync(outFile.uri, {
    mimeType: 'application/json',
    dialogTitle: '存储到“文件” (iCloud 云盘)',
    UTI: 'public.json',
  });
}

export async function importSubscriptionsFromICloudDrive(
  existingList: SubscriptionItem[]
): Promise<{ items: SubscriptionItem[]; importedCount: number }> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'public.json', '*/*'],
    copyToCacheDirectory: true,
  });
  if (picked.canceled || !picked.assets || picked.assets.length === 0) {
    return { items: existingList, importedCount: 0 };
  }

  const asset = picked.assets[0];
  let textContent = '';
  if (Platform.OS === 'web') {
    const res = await fetch(asset.uri);
    textContent = await res.text();
  } else {
    const f = new File(asset.uri);
    textContent = await f.text();
  }

  const parsed = JSON.parse(textContent);
  const incoming: SubscriptionItem[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.subscriptions)
    ? parsed.subscriptions
    : [];

  if (incoming.length === 0) {
    throw new Error('文件中未找到有效的订阅记录');
  }

  let working = [...existingList];
  for (const item of incoming) {
    if (!item.name) continue;
    const cleanItem: SubscriptionItem = {
      id: String(item.id || `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
      name: String(item.name),
      price: Number(item.price) || 0,
      currency: item.currency || 'CNY',
      cycle: item.cycle || 'monthly',
      startDate: item.startDate || new Date().toISOString().slice(0, 10),
      remindDaysBefore: Number(item.remindDaysBefore ?? 3),
      category: item.category || 'other',
      notes: item.notes || '',
    };
    const saved = await saveSubscriptionItem(cleanItem, working);
    working = saved.items;
  }

  return { items: working, importedCount: incoming.length };
}
