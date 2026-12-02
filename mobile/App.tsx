import {subscribeGarminReset} from './src/services/garminCache';
import {SleepDetailSheet} from './src/components/SleepDetailSheet';
import { personalPrice } from './src/services/subscriptionBilling';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { startMealSync } from './src/services/mealDiary';
import AsyncStorage, { subscribeStorage } from './src/services/syncedStorage';
import { hiddenLocalIds, normalizeHiddenLists, toggleHiddenList } from './src/services/reminderPreferences';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  GlassContainer,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  FadeIn,
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import type {
  AppleEventItem,
  AppleReminderItem,
  DailyBriefData,
  GarminDailyData,
  GarminRunningHubData,
  SubscriptionItem,
  VoiceActionItem,
  VoiceNoteItem,
} from './src/types';
import {
  fetchDailyBrief,
  readStartupCache,
  fetchGarminDaily,
  fetchGarminRunningHub,
  fetchVoiceNotes,
} from './src/services/api';
import {
  createAppleReminder,
  syncAppleCalendarAndReminders,
  toggleAppleReminder,
} from './src/services/appleSync';
import { HealthBentoRow } from './src/components/HealthBentoRow';
import { HealthDetailView } from './src/components/HealthDetailView';
import { KeyboardAwareSheet } from './src/components/KeyboardAwareSheet';
import { OvernightStatusCard } from './src/components/OvernightStatusCard';
import { StrengthHubView } from './src/components/StrengthHubView';
import { RunningHubView } from './src/components/RunningHubView';
import { VoiceMemoSection } from './src/components/VoiceMemoSection';
import { ActivityCalendarPage } from './src/components/ActivityCalendarPage';
import { SettingsModal } from './src/components/SettingsModal';
import { LiquidGlassTabBar, type NavTabKey } from './src/components/LiquidGlassTabBar';
import { SpringPressable } from './src/components/SpringPressable';
import { SubscriptionsView } from './src/components/SubscriptionsView';
import { WorkoutDetailModal } from './src/components/WorkoutDetailModal';
import {
  CURRENCY_META,
  computeNextBilling,
  loadAndSyncSubscriptions,
} from './src/services/subscriptionSync';

SystemUI.setBackgroundColorAsync('#F5F4F0').catch(() => {});

const HIDDEN_LISTS_KEY = 'mydaily.hiddenReminderListIds';
const LAYOUT_SPRING = LinearTransition.springify().damping(22).stiffness(260);
const ENTER_SPRING = (delayMs = 0) =>
  FadeInDown.delay(delayMs).springify().damping(22).stiffness(260).mass(0.78);

function formatDateOffset(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function useHiddenLists(storageKey: string, lists: { id: string; title: string }[]) {
  const [hiddenLists, setHiddenLists] = useState<string[] | null>(null);
  const [savingLists, setSavingLists] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(storageKey).then(raw => {
      const ids: unknown = raw ? JSON.parse(raw) : [];
      setHiddenLists(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []);
    }).catch(() => setHiddenLists([]));
    return subscribeStorage(keys => { if (keys.includes(storageKey)) { void AsyncStorage.getItem(storageKey).then(raw => { const ids: unknown = raw ? JSON.parse(raw) : []; setHiddenLists(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []); }).catch(() => {}); } });
  }, [storageKey]);
  useEffect(() => {
    if (!hiddenLists || !lists.length) return;
    const normalized = normalizeHiddenLists(hiddenLists, lists);
    if (JSON.stringify(normalized) !== JSON.stringify(hiddenLists)) {
      void AsyncStorage.setItem(storageKey, JSON.stringify(normalized)).then(() => setHiddenLists(normalized)).catch(() => {});
    }
  }, [hiddenLists, lists, storageKey]);
  async function toggleList(id: string) {
    if (!hiddenLists || savingLists) return;
    const next = toggleHiddenList(hiddenLists, id, lists);
    setSavingLists(true);
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      setHiddenLists(next);
    } catch {
      Alert.alert('未能保存文件夹设置', '请重试。');
    } finally {
      setSavingLists(false);
    }
  }
  return {hiddenLists: hiddenLists ? hiddenLocalIds(hiddenLists, lists) : null, savingLists, toggleList};
}

function reminderListId(r: AppleReminderItem) {
  return r.list_id || r.list_title || '提醒事项';
}

function useRequestGeneration() {
  const generation = useRef(0);
  const next = useCallback(() => ++generation.current, []);
  const snapshot = useCallback(() => generation.current, []);
  const isCurrent = useCallback((value: number) => generation.current === value, []);
  return useMemo(() => ({next, snapshot, isCurrent}), [next, snapshot, isCurrent]);
}

function DashboardScreen() {
  useEffect(startMealSync, []);
  const [selectedDate, setSelectedDate] = useState(() => formatDateOffset(0));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const loadGeneration = useRequestGeneration();
  const [sleepOpen, setSleepOpen] = useState(false);
  const [cacheRevision, setCacheRevision] = useState(0);
  const [sportsRefresh, setSportsRefresh] = useState(0);
  const [sport, setSport] = useState<'running' | 'cycling' | 'strength'>('running');
  const [cyclingHub, setCyclingHub] = useState<GarminRunningHubData | null>(null);
  const [cyclingLoading, setCyclingLoading] = useState(true);
  const consumedRefresh=useRef<Record<string,number>>({});
  const [undoReminder,setUndoReminder]=useState<AppleReminderItem|null>(null);
  useEffect(()=>{if(!undoReminder)return;const timer=setTimeout(()=>setUndoReminder(null),8000);return()=>clearTimeout(timer);},[undoReminder]);
  const [activeTab, setActiveTab] = useState<NavTabKey>('today');
  const [systemLists, setSystemLists] = useState<{ id: string; title: string }[]>([]);
  const [showCompleted, setShowCompleted] = useState(false);
  const [manageLists, setManageLists] = useState(false);
  const [manageFocus, setManageFocus] = useState(false);
  const {hiddenLists, savingLists, toggleList} = useHiddenLists(HIDDEN_LISTS_KEY, systemLists);
  const focusLists = useHiddenLists('mydaily.hiddenFocusReminderListIds', systemLists);
  const [collapsedLists, setCollapsedLists] = useState<Record<string, boolean>>({});
  const [todoSubMode, setTodoSubMode] = useState<'reminders' | 'voice'>('reminders');

  const [health, setHealth] = useState<GarminDailyData | null>(null);
  const [runningHub, setRunningHub] = useState<GarminRunningHubData | null>(null);
  const [runningHubLoading, setRunningHubLoading] = useState<boolean>(true);
  const [events, setEvents] = useState<AppleEventItem[]>([]);
  const [reminders, setReminders] = useState<AppleReminderItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [icloudSubSynced, setIcloudSubSynced] = useState<boolean>(false);
  const [voiceNotes, setVoiceNotes] = useState<VoiceNoteItem[]>([]);
  const [brief, setBrief] = useState<DailyBriefData | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [briefRefreshing, setBriefRefreshing] = useState<boolean>(false);
  const [bannerExpanded, setBannerExpanded] = useState<boolean>(true);
  const [syncHint, setSyncHint] = useState<string>('');

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<string | null>(null);
  const [addTodoOpen, setAddTodoOpen] = useState<boolean>(false);
  const [newTodoTitle, setNewTodoTitle] = useState<string>('');
  const [newTodoTime, setNewTodoTime] = useState<string>('');
  const [newTodoNotes, setNewTodoNotes] = useState<string>('');

  const bannerChevron = useSharedValue(180);
  useEffect(() => {
    bannerChevron.set(withSpring(bannerExpanded ? 180 : 0, {
      damping: 20,
      stiffness: 280,
    }));
  }, [bannerExpanded, bannerChevron]);

  const bannerChevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${bannerChevron.value}deg` }],
  }));

  const canUseGlassBtn =
    Platform.OS === 'ios' &&
    isGlassEffectAPIAvailable() &&
    isLiquidGlassAvailable();

  const dateStr = selectedDate;

  const loadAll = useCallback(async (forceRefresh = false) => {
    const generation = loadGeneration.next();
    const current = () => loadGeneration.isCurrent(generation);
    if(forceRefresh) setSportsRefresh(v=>v+1);
    // Local hydration never waits for a cloud service, Apple permissions or AI.
    const local = readStartupCache(dateStr).then(saved=>{
      if(!current())return;
      if(saved.health){setHealth(saved.health);setLoading(false);setSyncHint('展示本机缓存，正在后台更新');}
      if(saved.brief)setBrief(saved.brief);
      setSubscriptions(saved.subscriptions);
    }).catch(()=>{});
    const appleTask = syncAppleCalendarAndReminders(dateStr).then(r=>{
      if(current()){setEvents(r.events);setSystemLists(r.lists);setReminders(r.reminders);}return r;
    });
    const healthTask = (async()=>{
      await local;
      const r=await fetchGarminDaily(dateStr,forceRefresh);
      if(current()) {if(r.data)setHealth(r.data);setSyncHint(r.error || '佳明数据已更新');setLoading(false);setRefreshing(false);}
      return r;
    })();
    const voiceTask=fetchVoiceNotes(dateStr).then(r=>{if(current())setVoiceNotes(r);});
    const subTask=local.then(()=>loadAndSyncSubscriptions()).then(r=>{if(current()){setSubscriptions(r.items);setIcloudSubSynced(r.icloudSynced);}});
    // A slow/failed source does not hold the other cards or the refresh spinner.
    void Promise.allSettled([appleTask,healthTask]).then(results=>{
      if(!current())return;
      const apple=results[0].status==="fulfilled"?results[0].value:null;
      const garmin=results[1].status==="fulfilled"?results[1].value:null;
      if(apple && garmin?.data)void fetchDailyBrief(dateStr,garmin.data,apple.events,apple.reminders,forceRefresh).then(value=>{if(current()&&value)setBrief(value);}).catch(()=>{});
    });
    await Promise.allSettled([appleTask,healthTask,voiceTask,subTask]);
    if(!current())return;
    setLoading(false);setRefreshing(false);

  },[dateStr,loadGeneration]);
  useEffect(()=>{const timer=setTimeout(()=>void loadAll(false),0);return()=>clearTimeout(timer);},[loadAll]);
  useEffect(()=>subscribeStorage(keys=>{if(keys.some(k=>k==='mydaily_subscriptions_v1'||k==='mydaily_server_url_v1'||k==='mydaily_api_token_v1'))void loadAll(false);}),[loadAll]);
  useEffect(()=>subscribeGarminReset(()=>{
    loadGeneration.next();setRunningHub(null);setCyclingHub(null);setHealth(null);setBrief(null);
    setSelectedWorkoutId(null);setCacheRevision(v=>v+1);
  }),[loadGeneration]);
  useEffect(()=>{
    if(activeTab!=='run'||sport==='strength')return;
    let live=true;
    const cycling=sport==='cycling';
    const setHub=cycling?setCyclingHub:setRunningHub;
    const setBusy=cycling?setCyclingLoading:setRunningHubLoading;
    void Promise.resolve().then(()=>{
    if(!live)return;
    setBusy(true);
    const force=(consumedRefresh.current[sport] ?? 0)<sportsRefresh;
    consumedRefresh.current[sport]=sportsRefresh;
    return fetchGarminRunningHub(force,sport,saved=>{if(live){setHub(saved);setBusy(false);}})
      .then(r=>{if(live && r.data)setHub(r.data);}).catch(()=>{})
      .finally(()=>{if(live)setBusy(false);});
    });
    return ()=>{live=false;};
  },[activeTab,sport,sportsRefresh,cacheRevision]);

  const handlePullRefresh = () => {
    setRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    loadAll(true);
  };

  const handleSelectDate = (day: string) => {
    setCalendarOpen(false);
    setActiveTab('today');
    if (day === dateStr) return;
    loadGeneration.next();
    setHealth(null); setBrief(null); setEvents([]); setReminders([]); setVoiceNotes([]);
    setSyncHint(''); setLoading(true); setRefreshing(false); setBriefRefreshing(false);
    setSelectedDate(day);
    Haptics.selectionAsync().catch(() => {});
  };

  const handleForceBrief = async () => {
    setBriefRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const generation = loadGeneration.snapshot();
    const updated = await fetchDailyBrief(dateStr, health, events, reminders, true);
    if (loadGeneration.isCurrent(generation)) { if (updated) setBrief(updated); setBriefRefreshing(false); }
  };

  const handleToggleReminder = useCallback(async (item: AppleReminderItem) => {
    const next = !item.completed;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setReminders((prev) =>
      prev.map((r) => (r.id === item.id ? { ...r, completed: next } : r))
    );
    try {
      await toggleAppleReminder(item.id, next);
      setUndoReminder(next ? item : null);
    } catch (err: any) {
      Alert.alert('更新提醒事项失败', err?.message || '请检查权限');
      loadAll(false);
    }
  }, [loadAll]);

  const handleCreateReminder = async () => {
    if (!newTodoTitle.trim()) return;
    try {
      await createAppleReminder(newTodoTitle, newTodoNotes, newTodoTime || null, dateStr);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setNewTodoTitle('');
      setNewTodoTime('');
      setNewTodoNotes('');
      setAddTodoOpen(false);
      const appleRes = await syncAppleCalendarAndReminders(dateStr);
      if (Platform.OS !== 'ios') {
        setReminders((prev) => [
          {
            id: `demo-${Date.now()}`,
            title: newTodoTitle.trim(),
            due_date: newTodoTime || null,
            completed: false,
            priority: 1,
            notes: newTodoNotes || null,
            list_title: '提醒事项',
          },
          ...prev,
        ]);
      } else {
        setSystemLists(appleRes.lists);
        setReminders(appleRes.reminders);
      }
    } catch (err: any) {
      Alert.alert('新建提醒失败', err?.message || '请检查提醒事项权限');
    }
  };

  const handleAddVoiceAction = async (act: VoiceActionItem) => {
    try {
      await createAppleReminder(act.title, '来自 MyDaily 语音速记', act.due_time_hint, dateStr);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert('已写入苹果提醒事项', `「${act.title}」已同步到手机系统提醒事项！`);
      const appleRes = await syncAppleCalendarAndReminders(dateStr);
      if (Platform.OS === 'ios') {
        setSystemLists(appleRes.lists);
        setReminders(appleRes.reminders);
      }
    } catch (err: any) {
      Alert.alert('添加失败', err?.message || '请检查提醒事项权限');
    }
  };

  const upcomingAlertSubs = useMemo(() => {
    return subscriptions
      .filter(s => s.cycle !== 'lifetime' || s.endDate)
      .map((s) => ({ ...s, ...computeNextBilling(s.startDate, s.cycle, s) }))
      .filter((s) => s.daysRemaining >= 0 && s.daysRemaining <= s.remindDaysBefore)
      .sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [subscriptions]);

  const priorityItems = useMemo(() => {
    const incompleteRems = reminders.filter((r) => !r.completed && focusLists.hiddenLists !== null && !focusLists.hiddenLists.includes(reminderListId(r)));
    const list: (| { kind: 'event'; time: string; title: string; sub: string; raw: AppleEventItem }
      | { kind: 'reminder'; time: string; title: string; sub: string; raw: AppleReminderItem }
      | { kind: 'sub'; time: string; title: string; sub: string })[] = [];

    for (const sub of upcomingAlertSubs.slice(0, 2)) {
      const sym = CURRENCY_META[sub.currency]?.symbol || '¥';
      list.push({
        kind: 'sub',
        time: sub.daysRemaining === 0 ? '今天' : `${sub.daysRemaining}天后`,
        title: `💳 ${sub.name} ${sub.endDate ? '即将到期' : '即将续费'} (${sym}${sub.priceUnknown ? '金额未知' : personalPrice(sub).toFixed(2)})`,
        sub: sub.endDate ? `自定义到期日 ${sub.nextDateStr} · 查看是否需要续订` : `续费日 ${sub.nextDateStr} · 如不再使用请及时取消自动扣费`,
      });
    }

    for (const ev of events.slice(0, 2)) {
      list.push({
        kind: 'event',
        time: ev.start || '日程',
        title: ev.title,
        sub: [ev.calendar_title, ev.location].filter(Boolean).join(' · ') || '苹果日历日程',
        raw: ev,
      });
    }
    for (const rem of incompleteRems.slice(0, 3)) {
      list.push({
        kind: 'reminder',
        time: rem.due_date || '待办',
        title: rem.title,
        sub: rem.notes || `来自「${rem.list_title || '提醒事项'}」`,
        raw: rem,
      });
    }
    return list.slice(0, 5);
  }, [events, reminders, upcomingAlertSubs, focusLists.hiddenLists]);

  const timelineBlocks = useMemo(() => {
    const blocks: {
      id: string;
      sortKey: string;
      badgeText: string;
      dotColor: string;
      title: string;
      subtitle?: string;
      kind: 'event' | 'voice' | 'reminder' | 'workout';
      workoutId?: string;
      reminderRef?: AppleReminderItem;
    }[] = [];

    for (const w of health?.today_workouts || []) {
      blocks.push({
        id: `wk-${w.id}`,
        sortKey: w.start_time || '12:00',
        badgeText: `${w.start_time} 起 · ${w.duration_text} · 佳明${w.category_cn}`,
        dotColor: '#10B981',
        title: `🏃 ${w.name}`,
        subtitle: w.summary_line,
        kind: 'workout',
        workoutId: w.id,
      });
    }

    for (const ev of events) {
      blocks.push({
        id: `ev-${ev.id}`,
        sortKey: ev.all_day ? '00:00' : ev.start,
        badgeText: ev.all_day
          ? '全天日程'
          : `${ev.start} - ${ev.end} · ${ev.durationMinutes} 分钟`,
        dotColor: ev.color || '#3B82F6',
        title: ev.title,
        subtitle: ev.location ? `📍 ${ev.location}` : `📅 ${ev.calendar_title || '苹果日历'}`,
        kind: 'event',
      });
    }

    for (const vn of voiceNotes) {
      blocks.push({
        id: `vn-${vn.id}`,
        sortKey: vn.created_time || '12:00',
        badgeText:
          `${vn.created_time} 起` +
          (vn.duration_seconds > 0 ? ` · ${Math.round(vn.duration_seconds)} 秒` : ' · 语音速记'),
        dotColor: '#8B5CF6',
        title: vn.title,
        subtitle: vn.transcript,
        kind: 'voice',
      });
    }

    for (const rem of reminders) {
      if (rem.due_date && !rem.completed) {
        blocks.push({
          id: `rem-${rem.id}`,
          sortKey: rem.due_date,
          badgeText: `${rem.due_date} 截止 · 提醒事项`,
          dotColor: rem.completed ? '#A1A1AA' : '#F59E0B',
          title: rem.title,
          subtitle: rem.notes || undefined,
          kind: 'reminder',
          reminderRef: rem,
        });
      }
    }

    return blocks.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [events, voiceNotes, reminders, health]);

  const reminderLists = new Map<string, typeof reminders>();
  for (const reminder of reminders) {
    const key = reminderListId(reminder);
    const list = reminderLists.get(key) || [];
    list.push(reminder);
    reminderLists.set(key, list);
  }
  const folderNames = new Map(systemLists.map(list => [list.id, list.title]));
  for (const [key, items] of reminderLists) folderNames.set(key, items[0].list_title || '提醒事项');
  const visibleLists = Array.from(reminderLists).filter(([key]) => !hiddenLists?.includes(key));
  const todoLists = visibleLists.map(([key, list]): [string, typeof reminders] => [key, list.filter(r => showCompleted ? r.completed : !r.completed)]).filter(([,list])=>list.length > 0);
  const completedCount = visibleLists.reduce((n,[,list])=>n+list.filter(r=>r.completed).length,0);
  const incompleteCount = visibleLists.reduce((count, [, items]) => count + items.filter(r => !r.completed).length, 0);

  const renderTopRightIcon = (
    iconName: keyof typeof Ionicons.glyphMap,
    size: number,
    onPress: () => void
  ) => {
    if (canUseGlassBtn) {
      return (
        <SpringPressable scaleDown={0.9} onPress={onPress}>
          <GlassView
            glassEffectStyle="regular"
            isInteractive
            colorScheme="light"
            style={styles.glassIconBtn}
          >
            <Ionicons name={iconName} size={size} color="#18181B" />
          </GlassView>
        </SpringPressable>
      );
    }
    return (
      <SpringPressable style={styles.iconBtn} scaleDown={0.9} onPress={onPress}>
        <Ionicons name={iconName} size={size} color="#27272A" />
      </SpringPressable>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" />

      {/* Top Header Bar */}
      <View style={styles.topBar}>
        <View style={styles.daySwitchRow}>
          <SpringPressable scaleDown={0.94} onPress={() => handleSelectDate(formatDateOffset(dateStr === formatDateOffset(0) ? -1 : 0))}>
            <Text style={styles.dayMutedTxt}>
              {dateStr === formatDateOffset(0) ? '昨天' : '今天'}
            </Text>
          </SpringPressable>

          <SpringPressable
            style={styles.todayTitleWrap}
            scaleDown={0.94}
            onPress={() => setCalendarOpen(true)}
          >
            <Text style={styles.dayActiveTxt}>
              {dateStr === formatDateOffset(0) ? '今天' : dateStr === formatDateOffset(-1) ? '昨天' : dateStr.slice(2).replaceAll('-', '/')}
            </Text>
            <Ionicons
              name="chevron-down"
              size={16}
              color="#18181B"
              style={{ marginTop: 4 }}
            />
          </SpringPressable>
        </View>

        {canUseGlassBtn ? (
          <GlassContainer spacing={8} style={styles.topRightIcons}>
            {renderTopRightIcon('add', 23, () => setAddTodoOpen(true))}
            {renderTopRightIcon('sync-outline', 19, () => handlePullRefresh())}
            {renderTopRightIcon('settings-outline', 19, () => setSettingsOpen(true))}
          </GlassContainer>
        ) : (
          <View style={styles.topRightIcons}>
            {renderTopRightIcon('add', 23, () => setAddTodoOpen(true))}
            {renderTopRightIcon('sync-outline', 19, () => handlePullRefresh())}
            {renderTopRightIcon('settings-outline', 19, () => setSettingsOpen(true))}
          </View>
        )}
      </View>

      {/* Main Scrollable Content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handlePullRefresh} tintColor="#18181B" />
        }
      >
        {activeTab === 'today' && (
          <Animated.View
            key={`today-${dateStr}`}
            entering={ENTER_SPRING(0)}
            layout={LAYOUT_SPRING}
          >
            {/* 1. Dark AI Status Capsule */}
            <Animated.View layout={LAYOUT_SPRING} style={styles.darkCapsuleWrap}>
              <SpringPressable
                style={styles.darkCapsule}
                scaleDown={0.982}
                onPress={handleForceBrief}
              >
                <View style={styles.capsuleTopRow}>
                  <View style={styles.sparkleCircle}>
                    {briefRefreshing ? (
                      <ActivityIndicator size="small" color="#FBBF24" />
                    ) : (
                      <Ionicons name="sparkles" size={15} color="#FDE68A" />
                    )}
                  </View>
                  <Animated.View layout={LAYOUT_SPRING} style={{ flex: 1 }}>
                    <Text style={styles.capsuleTitle} numberOfLines={1}>
                      {brief?.headline || (loading ? '正在整理今日健康与日程...' : '点击生成今日状态总结')}
                    </Text>
                    {bannerExpanded && !!brief?.advice && (
                      <Animated.Text entering={FadeIn.duration(180)} style={styles.capsuleSub}>
                        {brief.advice}
                      </Animated.Text>
                    )}
                  </Animated.View>
                  <Pressable
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setBannerExpanded((v) => !v);
                    }}
                  >
                    <Animated.View style={bannerChevronStyle}>
                      <Ionicons name="chevron-down" size={18} color="#9CA3AF" />
                    </Animated.View>
                  </Pressable>
                </View>
              </SpringPressable>

              <View style={styles.capsuleFooterBar}>
                <Text style={styles.capsuleFooterTxt} numberOfLines={1}>
                  {syncHint || '下拉刷新同步最新佳明手表、日历与提醒事项'}
                </Text>
                {brief?.quota?.exhausted ? (
                  <Text style={[styles.geminiBadge, { color: '#D97706' }]}>
                    免费额度已停用 ({brief.quota.used}/{brief.quota.limit})
                  </Text>
                ) : brief?.source === 'gemini' ? (
                  <Text style={styles.geminiBadge}>
                    Gemini AI{brief.quota ? ` ${brief.quota.used}/${brief.quota.limit}` : ''}
                  </Text>
                ) : null}
              </View>
            </Animated.View>

            {/* 2. Three-Column Garmin Health Bento Grid */}
            <Animated.View entering={ENTER_SPRING(35)} layout={LAYOUT_SPRING}>
              <HealthBentoRow
                health={health}
                loading={loading}
                onPressSleep={() => setSleepOpen(true)}
              />
            </Animated.View>

            {/* 2.5 Garmin Morning Overnight Vitals Baseline Range Check */}
            <Animated.View entering={ENTER_SPRING(65)} layout={LAYOUT_SPRING}>
              <OvernightStatusCard overnight={health?.overnight_status} compact defaultExpanded />
            </Animated.View>

            {/* 3. "今天的重点" Card */}
            <Animated.View
              entering={ENTER_SPRING(95)}
              layout={LAYOUT_SPRING}
              style={styles.sectionCard}
            >
              <View style={styles.cardHeaderRow}>
                <Text style={styles.sectionTitle}>{dateStr === formatDateOffset(0) ? '今天的重点' : '当天的重点'}</Text>
                <Pressable accessibilityRole="button" accessibilityState={{expanded: manageFocus}} hitSlop={6}
                  onPress={() => setManageFocus(v => !v)}>
                  <Text style={{color:'#0369A1',fontWeight:'600'}}>{manageFocus ? '完成' : '筛选待办'}</Text>
                </Pressable>
                <Text style={styles.updatedTimeTxt}>
                  {brief?.generated_at ? `${brief.generated_at} 更新` : dateStr.slice(5)}
                </Text>
              </View>

              {manageFocus && <View style={{gap:6}}>
                <Text style={styles.updatedTimeTxt}>勾选要在「今天的重点」显示的待办文件夹</Text>
                {!folderNames.size && <Text style={styles.updatedTimeTxt}>暂无已读取的待办文件夹</Text>}
                {Array.from(folderNames, ([id,title]) => {
                  const shown = !focusLists.hiddenLists?.includes(id);
                  return <Pressable key={id} accessibilityRole="switch" accessibilityState={{checked:shown}}
                    disabled={!focusLists.hiddenLists || focusLists.savingLists}
                    onPress={() => focusLists.toggleList(id)} style={styles.todoCard}>
                    <Ionicons name={shown ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={shown ? '#059669' : '#71717A'} />
                    <Text style={styles.todoCardTitle}>{title}</Text>
                  </Pressable>;
                })}
              </View>}

              {focusLists.hiddenLists?.length === 0 && (
                <Text style={styles.overviewSentence}>
                  {brief?.highlight_overview || '结合佳明身体电量合理分配今日日程与待办'}
                </Text>
              )}

              {priorityItems.length === 0 ? (
                <SpringPressable
                  style={styles.emptyPriorityBtn}
                  onPress={() => setAddTodoOpen(true)}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#71717A" />
                  <Text style={styles.emptyPriorityTxt}>今日暂无重点事项，点此添加一条提醒事项</Text>
                </SpringPressable>
              ) : (
                <View style={styles.priorityList}>
                  {priorityItems.map((item, idx) => (
                    <SpringPressable
                      key={`${item.kind}-${idx}`}
                      style={[
                        styles.priorityRow,
                        idx > 0 && styles.priorityRowBorder,
                      ]}
                      scaleDown={0.982}
                      onPress={() => {
                        if (item.kind === 'reminder') {
                          handleToggleReminder(item.raw);
                        } else if (item.kind === 'sub') {
                          setActiveTab('subs');
                        }
                      }}
                    >
                      <Text style={styles.priorityTime}>{item.time}</Text>
                      <View style={styles.priorityBody}>
                        <View style={styles.priorityTitleLine}>
                          {item.kind === 'reminder' && (
                            <Ionicons
                              name={item.raw.completed ? 'checkbox' : 'square-outline'}
                              size={17}
                              color={item.raw.completed ? '#10B981' : '#52525B'}
                              style={{ marginRight: 5 }}
                            />
                          )}
                          <Text
                            style={[
                              styles.priorityTitle,
                              item.kind === 'reminder' &&
                                item.raw.completed &&
                                styles.completedStrike,
                            ]}
                            numberOfLines={1}
                          >
                            {item.title}
                          </Text>
                        </View>
                        <Text style={styles.prioritySub} numberOfLines={2}>
                          {item.sub}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={15} color="#D4D4D8" />
                    </SpringPressable>
                  ))}
                </View>
              )}
            </Animated.View>

            {/* 4. "今天的时段" Section */}
            <Animated.View entering={ENTER_SPRING(125)} layout={LAYOUT_SPRING}>
              <View style={styles.timelineHeaderRow}>
                <Text style={styles.sectionTitle}>{dateStr === formatDateOffset(0) ? '今天的时段' : '当天的时段'}</Text>
                <Text style={styles.updatedTimeTxt}>
                  共 {timelineBlocks.length} 个时段记录
                </Text>
              </View>

              {timelineBlocks.length === 0 ? (
                <View style={styles.emptyTimelineCard}>
                  <Text style={styles.emptyTimelineTxt}>
                    当天没有固定时间块的会议或语音记录
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {timelineBlocks.map((b) => (
                    <Animated.View key={b.id} layout={LAYOUT_SPRING}>
                      <SpringPressable
                        style={styles.timeBlockCard}
                        scaleDown={0.98}
                        onPress={() => {
                          if (b.kind === 'voice') {
                            setActiveTab('todos');
                            setTodoSubMode('voice');
                          }
                          if (b.kind === 'workout' && b.workoutId) {
                            setSelectedWorkoutId(b.workoutId);
                          } else if (b.kind === 'workout') {
                            setActiveTab('health');
                          }
                          if (b.kind === 'reminder' && b.reminderRef) {
                            handleToggleReminder(b.reminderRef);
                          }
                        }}
                      >
                        <View style={styles.timeBlockTop}>
                          <View style={[styles.dot, { backgroundColor: b.dotColor }]} />
                          <Text style={styles.timeBlockMeta}>{b.badgeText}</Text>
                          <Ionicons
                            name="chevron-forward"
                            size={14}
                            color="#D4D4D8"
                            style={{ marginLeft: 'auto' }}
                          />
                        </View>
                        <Text
                          style={[
                            styles.timeBlockTitle,
                            b.reminderRef?.completed && styles.completedStrike,
                          ]}
                        >
                          {b.title}
                        </Text>
                        {!!b.subtitle && (
                          <Text style={styles.timeBlockSub} numberOfLines={2}>
                            {b.subtitle}
                          </Text>
                        )}
                      </SpringPressable>
                    </Animated.View>
                  ))}
                </View>
              )}
            </Animated.View>
          </Animated.View>
        )}

        {activeTab === 'todos' && (
          <Animated.View
            key={`todos-${dateStr}`}
            entering={ENTER_SPRING(0)}
            layout={LAYOUT_SPRING}
            style={{ gap: 12 }}
          >
            {/* Merged Todos & Voice Memos Header + Sub-Filter */}
            <View style={styles.todosHeaderCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>待办与语音速记</Text>
                <Text style={styles.updatedTimeTxt}>
                  待办未完 {incompleteCount} 项 · 今日速记 {voiceNotes.length} 条
                </Text>
              </View>
              <SpringPressable
                style={styles.newTodoPill}
                onPress={() => setAddTodoOpen(true)}
              >
                <Ionicons name="add" size={18} color="#FFFFFF" />
                <Text style={styles.newTodoPillTxt}>新建待办</Text>
              </SpringPressable>
            </View>

            <View style={styles.todoSegmentBar}>
              {(
                [
                  { key: 'reminders', label: `提醒待办 (${incompleteCount})` },
                  { key: 'voice', label: `语音备忘录 (${voiceNotes.length})` },
                ] as const
              ).map((seg) => {
                const active = todoSubMode === seg.key;
                return (
                  <SpringPressable
                    key={seg.key}
                    style={[
                      styles.todoSegmentBtn,
                      active && styles.todoSegmentBtnActive,
                    ]}
                    scaleDown={0.97}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setTodoSubMode(seg.key);
                    }}
                  >
                    <Text
                      style={[
                        styles.todoSegmentTxt,
                        active && styles.todoSegmentTxtActive,
                      ]}
                    >
                      {seg.label}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>

            {/* Reminders Section */}
            <Animated.View key={`${todoSubMode}-${showCompleted}`} entering={FadeIn.duration(180)}>
            {(todoSubMode === 'reminders') && (
              <View style={{ gap: 10 }}>
                <View style={{flexDirection:'row',justifyContent:'flex-end'}}>
                  <Pressable accessibilityRole="button" accessibilityState={{selected:showCompleted}} onPress={()=>setShowCompleted(v=>!v)} style={{padding:12}}><Text style={{color:'#0284C7',fontWeight:'600'}}>{showCompleted ? '返回未完成' : `查看已完成 (${completedCount})`}</Text></Pressable>
                </View>
                <Pressable accessibilityRole="button" accessibilityState={{expanded: manageLists}} onPress={() => setManageLists(!manageLists)} style={styles.todoCard}>
                  <Ionicons name="options-outline" size={20} color="#0284C7" />
                  <Text style={styles.todoCardTitle}>{manageLists ? '完成' : '管理文件夹'}</Text>
                </Pressable>
                {manageLists && Array.from(folderNames, ([key, title]) => (
                  <Pressable key={key} accessibilityRole="switch" accessibilityState={{checked: !hiddenLists?.includes(key)}}
                    disabled={!hiddenLists || savingLists} onPress={() => toggleList(key)} style={styles.todoCard}>
                    <Ionicons name={hiddenLists?.includes(key) ? 'ellipse-outline' : 'checkmark-circle'} size={22} color={hiddenLists?.includes(key) ? '#71717A' : '#059669'} />
                    <Text style={styles.todoCardTitle}>{title}</Text>
                  </Pressable>
                ))}
                {todoLists.length === 0 ? (
                  <View style={styles.emptyTimelineCard}>
                    <Text style={styles.emptyTimelineTxt}>
                      {showCompleted ? '暂无已完成事项。' : '暂无未完成事项；已完成可在右上角查看，隐藏文件夹可在管理中调整。'}
                    </Text>
                  </View>
                ) : (
                  todoLists.map(([key, items]) => (
                    <View key={key} style={{ gap: 8 }}>
                      <SpringPressable accessibilityRole="button" accessibilityState={{expanded: !collapsedLists[key]}} onPress={() => setCollapsedLists(prev => ({ ...prev, [key]: !prev[key] }))} style={{flexDirection:'row', alignItems:'center', gap:8, paddingVertical:6}}>
                        <Ionicons name="folder-outline" size={19} color="#0284C7" />
                        <Text style={[styles.todoCardTitle, {flex:1}]}>{items[0].list_title || '提醒事项'} · {items.length}</Text>
                        <Ionicons name={collapsedLists[key] ? 'chevron-forward' : 'chevron-down'} size={16} color="#71717A" />
                      </SpringPressable>
                      {!collapsedLists[key] && items.map((rem) => (
                    <Animated.View key={rem.id} layout={LAYOUT_SPRING}>
                      <SpringPressable
                        style={styles.todoCard}
                        scaleDown={0.98}
                        onPress={() => handleToggleReminder(rem)}
                      >
                        <Ionicons
                          name={rem.completed ? 'checkmark-circle' : 'ellipse-outline'}
                          size={23}
                          color={rem.completed ? '#10B981' : '#71717A'}
                        />
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.todoCardTitle,
                              rem.completed && styles.completedStrike,
                            ]}
                          >
                            {rem.title}
                          </Text>
                          <Text style={styles.todoCardMeta}>
                            {[
                              rem.list_title,
                              rem.due_date ? `截止 ${rem.due_date}` : null,
                              rem.notes,
                            ]
                              .filter(Boolean)
                              .join(' · ') || '提醒事项'}
                          </Text>
                        </View>
                      </SpringPressable>
                    </Animated.View>
                      ))}
                    </View>
                  ))
                )}
              </View>
            )}

            {/* Voice Memo Section (Merged into Todos Page) */}
            {(todoSubMode === 'voice') && (
              <VoiceMemoSection
                dateStr={dateStr}
                notes={voiceNotes}
                onNotesChanged={async () => {
                  const v = await fetchVoiceNotes(dateStr);
                  setVoiceNotes(v);
                }}
                onAddActionToReminders={handleAddVoiceAction}
              />
            )}
            </Animated.View>
          </Animated.View>
        )}

        {activeTab === 'run' && (
          <View>
            <View style={[styles.todoSegmentBar,{marginBottom:12}]}>
              {(['running','cycling','strength'] as const).map(value => (
                <Pressable key={value} accessibilityRole="button" accessibilityState={{selected:sport === value}}
                  style={[styles.todoSegmentBtn,sport === value && styles.todoSegmentBtnActive]} onPress={() => setSport(value)}>
                  <Text style={[styles.todoSegmentTxt,sport === value && styles.todoSegmentTxtActive]}>{value === 'running' ? '跑步' : value === 'cycling' ? '骑行' : '健身'}</Text>
                </Pressable>
              ))}
            </View>
            <Animated.View key={sport} entering={FadeIn.duration(150)}>
            {sport === 'strength' ? <StrengthHubView key={cacheRevision} refreshVersion={sportsRefresh} onOpenWorkoutDetail={setSelectedWorkoutId}/> : <RunningHubView
              predictions={health?.race_predictions}
              vo2max={health?.body?.vo2max}
              gear={health?.gear}
              sport={sport}
              hub={sport === 'running' ? runningHub : cyclingHub}
              loading={sport === 'running' ? runningHubLoading : cyclingLoading}
              onOpenWorkoutDetail={(id) => setSelectedWorkoutId(id)}
              onRefresh={handlePullRefresh}
            />}
            </Animated.View>
          </View>
        )}

        {activeTab === 'subs' && (
          <Animated.View key="subs" entering={ENTER_SPRING(0)} layout={LAYOUT_SPRING}>
            <SubscriptionsView
              items={subscriptions}
              icloudSynced={icloudSubSynced}
              onChangeItems={(next, synced) => {
                setSubscriptions(next);
                if (synced !== undefined) setIcloudSubSynced(synced);
              }}
            />
          </Animated.View>
        )}

        {activeTab === 'health' && (
          <Animated.View key={`health-${dateStr}`} entering={ENTER_SPRING(0)} layout={LAYOUT_SPRING}>
            <HealthDetailView
              date={dateStr}
              health={health}
              onRefreshHealth={() => loadAll(true)}
            />
          </Animated.View>
        )}
      </ScrollView>

      {/* Bottom Floating Apple Liquid Glass Tab Bar */}
      {undoReminder && <Pressable style={{position:"absolute",bottom:100,left:24,right:24,padding:14,backgroundColor:"#DCFCE7",borderRadius:14}} onPress={()=>{void handleToggleReminder({...undoReminder,completed:true});setUndoReminder(null);}}><Text>已完成「{undoReminder.title}」 · 撤销</Text></Pressable>}
      <LiquidGlassTabBar
        activeTab={activeTab}
        onSelectTab={tab => { if (tab === 'run') setSport('running'); setActiveTab(tab); }}
        eventsCount={events.length}
        incompleteCount={incompleteCount}
        dueSubsCount={upcomingAlertSubs.length}
      />

      {/* Quick Add Apple Reminder Modal (Keyboard-Aware Immersive Sheet) */}
      <KeyboardAwareSheet
        visible={addTodoOpen}
        onClose={() => setAddTodoOpen(false)}
        header={
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionTitle}>新建苹果提醒事项</Text>
            <SpringPressable onPress={() => setAddTodoOpen(false)}>
              <Ionicons name="close-circle" size={26} color="#A1A1AA" />
            </SpringPressable>
          </View>
        }
        footer={
          <SpringPressable style={styles.modalSaveBtn} onPress={handleCreateReminder}>
            <Text style={styles.modalSaveTxt}>添加到 iPhone 提醒事项</Text>
          </SpringPressable>
        }
      >
        <TextInput
          style={styles.modalInput}
          placeholder="要做什么？（如：下午三点给客户发方案）"
          placeholderTextColor="#A1A1AA"
          value={newTodoTitle}
          onChangeText={setNewTodoTitle}
          returnKeyType="next"
          autoFocus
        />
        <TextInput
          style={styles.modalInput}
          placeholder="提醒时间（选填，格式如 15:30）"
          placeholderTextColor="#A1A1AA"
          value={newTodoTime}
          onChangeText={setNewTodoTime}
          keyboardType="numbers-and-punctuation"
          returnKeyType="next"
        />
        <TextInput
          style={styles.modalInput}
          placeholder="备注说明（选填）"
          placeholderTextColor="#A1A1AA"
          value={newTodoNotes}
          onChangeText={setNewTodoNotes}
          returnKeyType="done"
          onSubmitEditing={handleCreateReminder}
        />
      </KeyboardAwareSheet>

      {calendarOpen ? <ActivityCalendarPage key={cacheRevision} visible selectedDate={dateStr} onClose={() => setCalendarOpen(false)} onSelectDate={handleSelectDate} /> : null}
      <SleepDetailSheet visible={sleepOpen} onClose={()=>setSleepOpen(false)} date={dateStr} sleep={health?.sleep} />
      {/* Settings Modal */}
      <SettingsModal
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={() => loadAll(true)}
      />

      {/* Full Garmin Workout Analytics PageSheet Modal */}
      <WorkoutDetailModal
        activityId={selectedWorkoutId}
        onClose={() => setSelectedWorkoutId(null)}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider style={styles.rootProvider}>
      <DashboardScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  rootProvider: {
    flex: 1,
    backgroundColor: '#F5F4F0',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F4F0',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 10,
  },
  daySwitchRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 14,
  },
  todayTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dayActiveTxt: {
    fontSize: 27,
    fontWeight: '800',
    color: '#18181B',
    letterSpacing: -0.5,
  },
  dayMutedTxt: {
    fontSize: 18,
    fontWeight: '600',
    color: '#A1A1AA',
  },
  topRightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  iconBtn: {
    width: 35,
    height: 35,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
  },
  glassIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 15,
    paddingTop: 4,
    paddingBottom: 120,
  },
  darkCapsuleWrap: {
    backgroundColor: '#EBEAE4',
    borderRadius: 20,
    padding: 4,
    marginBottom: 12,
    overflow: 'hidden',
  },
  darkCapsule: {
    backgroundColor: '#1E222B',
    borderRadius: 17,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  capsuleTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  sparkleCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  capsuleTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#F9FAFB',
  },
  capsuleSub: {
    fontSize: 12.5,
    color: '#D1D5DB',
    marginTop: 4,
    lineHeight: 18.5,
  },
  capsuleFooterBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  capsuleFooterTxt: {
    fontSize: 11.5,
    color: '#71717A',
    flex: 1,
  },
  geminiBadge: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#4F46E5',
    marginLeft: 8,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.035)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#18181B',
  },
  updatedTimeTxt: {
    fontSize: 12,
    color: '#A1A1AA',
  },
  overviewSentence: {
    fontSize: 14,
    color: '#3F3F46',
    marginTop: 6,
    marginBottom: 12,
    lineHeight: 20,
    fontWeight: '500',
  },
  emptyPriorityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  emptyPriorityTxt: {
    fontSize: 13,
    color: '#71717A',
  },
  priorityList: {
    marginTop: 2,
  },
  priorityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 11,
    gap: 12,
  },
  priorityRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F4F4F5',
  },
  priorityTime: {
    width: 44,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#52525B',
    marginTop: 1,
  },
  priorityBody: {
    flex: 1,
    gap: 3,
  },
  priorityTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  priorityTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#18181B',
    flex: 1,
  },
  prioritySub: {
    fontSize: 12.5,
    color: '#71717A',
    lineHeight: 17.5,
  },
  completedStrike: {
    textDecorationLine: 'line-through',
    color: '#A1A1AA',
  },
  timelineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
    marginBottom: 10,
  },
  emptyTimelineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
  },
  emptyTimelineTxt: {
    fontSize: 13,
    color: '#A1A1AA',
  },
  timeBlockCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.035)',
    gap: 5,
  },
  timeBlockTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  timeBlockMeta: {
    fontSize: 12,
    color: '#71717A',
    fontWeight: '500',
  },
  timeBlockTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#18181B',
    marginTop: 1,
  },
  timeBlockSub: {
    fontSize: 13,
    color: '#71717A',
    lineHeight: 18.5,
  },
  todosHeaderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  todoSegmentBar: {
    flexDirection: 'row',
    backgroundColor: '#EBEAE4',
    borderRadius: 14,
    padding: 3.5,
    gap: 4,
  },
  todoSegmentBtn: {
    flex: 1,
    paddingVertical: 7.5,
    borderRadius: 11,
    alignItems: 'center',
  },
  todoSegmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  todoSegmentTxt: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#71717A',
  },
  todoSegmentTxtActive: {
    color: '#18181B',
    fontWeight: '700',
  },
  newTodoPill: {
    backgroundColor: '#1E222B',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  newTodoPillTxt: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  todoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  todoCardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#18181B',
  },
  todoCardMeta: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 3,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.34)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 34,
    gap: 12,
  },
  sheetGrabber: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#E4E4E7',
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalInput: {
    backgroundColor: '#F4F4F5',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#18181B',
  },
  modalSaveBtn: {
    backgroundColor: '#1E222B',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  modalSaveTxt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
