import React, { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { LinearTransition } from 'react-native-reanimated';
import type {
  BillingCycle,
  SubscriptionCategory,
  SubscriptionCurrency,
  SubscriptionItem,
} from '../types';
import {
  CATEGORY_META,
  CURRENCY_META,
  CYCLE_META,
  computeNextBilling,
  exportSubscriptionsToICloudDrive,
  importSubscriptionsFromICloudDrive,
  removeSubscriptionItem,
  saveSubscriptionItem,
  toMonthlyCny,
} from '../services/subscriptionSync';
import {
  cycleLabel,
  personalPrice,
  participantCount,
  validShareCount,
  lifetimeAverage,
  validCustomCycle,
  validStartDate,
} from '../services/subscriptionBilling';
import { KeyboardAwareSheet } from './KeyboardAwareSheet';
import { SpringPressable } from './SpringPressable';

interface Props {
  items: SubscriptionItem[];
  icloudSynced: boolean;
  onChangeItems: (next: SubscriptionItem[], synced?: boolean) => void;
}

const PRESET_TEMPLATES: {
  name: string;
  price: string;
  currency: SubscriptionCurrency;
  cycle: BillingCycle;
  category: SubscriptionCategory;
}[] = [
  {
    name: 'iCloud+ 200GB',
    price: '21',
    currency: 'CNY',
    cycle: 'monthly',
    category: 'cloud',
  },
  {
    name: '夸克网盘 SVIP',
    price: '15',
    currency: 'CNY',
    cycle: 'monthly',
    category: 'cloud',
  },
  {
    name: 'ChatGPT Plus',
    price: '20',
    currency: 'USD',
    cycle: 'monthly',
    category: 'ai',
  },
  {
    name: 'Claude Pro',
    price: '20',
    currency: 'USD',
    cycle: 'monthly',
    category: 'ai',
  },
  {
    name: 'Apple Music',
    price: '11',
    currency: 'CNY',
    cycle: 'monthly',
    category: 'music_video',
  },
  {
    name: 'B站大会员',
    price: '168',
    currency: 'CNY',
    cycle: 'yearly',
    category: 'music_video',
  },
  {
    name: '微信读书',
    price: '19',
    currency: 'CNY',
    cycle: 'monthly',
    category: 'learning',
  },
  {
    name: '训记 Pro',
    price: '88',
    currency: 'CNY',
    cycle: 'yearly',
    category: 'fitness',
  },
];

const ALL_CATEGORIES: SubscriptionCategory[] = [
  'cloud',
  'ai',
  'learning',
  'social',
  'music_video',
  'fitness',
  'other',
];

const ALL_CYCLES: BillingCycle[] = [
  'monthly',
  'quarterly',
  'semiannual',
  'yearly',
  'weekly',
  'custom',
  'lifetime',
];
const REMIND_OPTIONS = [1, 3, 5, 7];

function todayStr(): string {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const SubscriptionsView: React.FC<Props> = ({
  items,
  icloudSynced,
  onChangeItems,
}) => {
  const [filterCat, setFilterCat] = useState<'all' | SubscriptionCategory>(
    'all',
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [existingRemId, setExistingRemId] = useState<string | null | undefined>(
    null,
  );

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<SubscriptionCurrency>('CNY');
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [cycleCount, setCycleCount] = useState('2');
  const [shareCount, setShareCount] = useState('2');
  const [isShared, setIsShared] = useState(false);
  const totalParticipants = isShared ? Number(shareCount) : 1;
  const [cycleUnit, setCycleUnit] = useState<'month' | 'year'>('month');
  const [startDate, setStartDate] = useState(todayStr());
  const [remindDays, setRemindDays] = useState<number>(3);
  const [category, setCategory] = useState<SubscriptionCategory>('cloud');
  const [notes, setNotes] = useState('');

  const enrichedItems = useMemo(() => {
    return items
      .map((item) => {
        const nextInfo = computeNextBilling(item.startDate, item.cycle, item);
        const monthlyCny = toMonthlyCny(item);
        const isAlert =
          item.cycle !== 'lifetime' &&
          nextInfo.daysRemaining <= item.remindDaysBefore;
        return {
          ...item,
          nextDateStr: nextInfo.nextDateStr,
          daysRemaining: nextInfo.daysRemaining,
          monthlyCny,
          isAlert,
        };
      })
      .sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filterCat === 'all') return enrichedItems;
    return enrichedItems.filter((x) => x.category === filterCat);
  }, [enrichedItems, filterCat]);

  const totalMonthlyCny = useMemo(
    () => enrichedItems.reduce((sum, x) => sum + x.monthlyCny, 0),
    [enrichedItems],
  );

  const categoryBreakdown = useMemo(() => {
    if (totalMonthlyCny <= 0) return [];
    const map = new Map<SubscriptionCategory, number>();
    for (const x of enrichedItems) {
      if (x.cycle === 'lifetime') continue;
      map.set(x.category, (map.get(x.category) || 0) + x.monthlyCny);
    }
    return Array.from(map.entries())
      .map(([cat, val]) => ({
        cat,
        val,
        pct: Math.round((val / totalMonthlyCny) * 100),
      }))
      .sort((a, b) => b.val - a.val);
  }, [enrichedItems, totalMonthlyCny]);

  const openCreateModal = () => {
    setEditingId(null);
    setExistingRemId(null);
    setName('');
    setPrice('');
    setCurrency('CNY');
    setCycle('monthly');
    setCycleCount('2');
    setShareCount('2');
    setIsShared(false);
    setCycleUnit('month');
    setStartDate(todayStr());
    setRemindDays(3);
    setCategory('cloud');
    setNotes('');
    setModalOpen(true);
  };

  const openEditModal = (item: SubscriptionItem) => {
    setEditingId(item.id);
    setExistingRemId(item.icloudReminderId);
    setName(item.name);
    setPrice(String(item.price));
    setCurrency(item.currency);
    setCycle(item.cycle);
    setCycleCount(String(item.cycleCount ?? 2));
    setShareCount(String(Math.max(2, participantCount(item))));
    setIsShared(participantCount(item) > 1);
    setCycleUnit(item.cycleUnit ?? 'month');
    setStartDate(item.startDate);
    setRemindDays(item.remindDaysBefore);
    setCategory(item.category);
    setNotes(item.notes || '');
    setModalOpen(true);
  };

  const handleSave = async () => {
    const numPrice = parseFloat(price.replace(',', '.'));
    if (!name.trim()) {
      Alert.alert('请输入订阅名称', '例如：iCloud+、ChatGPT、B站大会员');
      return;
    }
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      Alert.alert('请输入有效金额', '例如：21 或 19.9');
      return;
    }
    if (!validStartDate(startDate.trim())) {
      Alert.alert('起始日期无效', '请填写真实日期，例如 2026-11-30');
      return;
    }
    if (
      cycle === 'custom' &&
      !validCustomCycle({ cycleCount: Number(cycleCount), cycleUnit })
    ) {
      Alert.alert('周期无效', '请填写 1 到 999 的整数，再选择月或年');
      return;
    }
    if (!validShareCount({ shareCount: totalParticipants })) {
      Alert.alert('合租人数无效', '请填写 1 到 999 的整数，人数包含你自己');
      return;
    }
    const cleanDate = startDate.trim();

    const subObj: SubscriptionItem = {
      id:
        editingId ||
        `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      icloudReminderId: existingRemId || null,
      name: name.trim(),
      price: numPrice,
      shareCount: totalParticipants,
      currency,
      cycle,
      cycleCount: cycle === 'custom' ? Number(cycleCount) : undefined,
      cycleUnit: cycle === 'custom' ? cycleUnit : undefined,
      startDate: cleanDate,
      remindDaysBefore: remindDays,
      category,
      notes: notes.trim(),
    };

    const res = await saveSubscriptionItem(subObj, items);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    onChangeItems(res.items, res.icloudSynced);
    setModalOpen(false);
  };

  const handleDelete = (item: SubscriptionItem) => {
    Alert.alert(
      '删除此订阅？',
      `将同时从本地与 iCloud 订阅列表中移除「${item.name}」。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: async () => {
            const next = await removeSubscriptionItem(item.id, items);
            Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Success,
            ).catch(() => {});
            onChangeItems(next);
            setModalOpen(false);
          },
        },
      ],
    );
  };

  const handleExportICloud = async () => {
    try {
      await exportSubscriptionsToICloudDrive(items);
    } catch (err: any) {
      Alert.alert('导出失败', err?.message || '请稍后重试');
    }
  };

  const handleImportICloud = async () => {
    try {
      const res = await importSubscriptionsFromICloudDrive(items);
      if (res.importedCount > 0) {
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
        onChangeItems(res.items, true);
        Alert.alert(
          '恢复成功',
          `已从 iCloud 云盘恢复 ${res.importedCount} 项订阅并同步闹钟！`,
        );
      }
    } catch (err: any) {
      Alert.alert('导入失败', err?.message || '请选择正确的备份 JSON 文件');
    }
  };

  const previewNext = useMemo(() => {
    if (
      !validStartDate(startDate.trim()) ||
      (cycle === 'custom' &&
        !validCustomCycle({ cycleCount: Number(cycleCount), cycleUnit }))
    )
      return null;
    return computeNextBilling(startDate.trim(), cycle, {
      cycleCount: Number(cycleCount),
      cycleUnit,
    });
  }, [startDate, cycle, cycleCount, cycleUnit]);

  return (
    <View style={styles.container}>
      {/* 1. Subfolio Hero Summary Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View>
            <Text style={styles.heroLbl}>每月固定订阅折算</Text>
            <View style={styles.heroPriceLine}>
              <Text style={styles.heroYen}>¥</Text>
              <Text style={styles.heroBigNum}>
                {totalMonthlyCny.toFixed(1)}
              </Text>
              <Text style={styles.heroPerMo}>/ 月</Text>
            </View>
            <Text style={styles.heroYearSub}>
              年度预估 ¥{Math.round(totalMonthlyCny * 12).toLocaleString()} · 共{' '}
              {items.length} 项生效中
            </Text>
          </View>

          <SpringPressable style={styles.addBtn} onPress={openCreateModal}>
            <Ionicons name="add" size={20} color="#18181B" />
            <Text style={styles.addBtnTxt}>记订阅</Text>
          </SpringPressable>
        </View>

        {/* Category Stacked Bar */}
        {categoryBreakdown.length > 0 && (
          <View style={{ gap: 7, marginTop: 14 }}>
            <View style={styles.catStackedBar}>
              {categoryBreakdown.map((c) => (
                <View
                  key={c.cat}
                  style={{
                    flex: Math.max(c.pct, 4),
                    backgroundColor: CATEGORY_META[c.cat]?.color || '#64748B',
                  }}
                />
              ))}
            </View>
            <View style={styles.catLegendWrap}>
              {categoryBreakdown.slice(0, 4).map((c) => (
                <View key={c.cat} style={styles.catLegendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      {
                        backgroundColor:
                          CATEGORY_META[c.cat]?.color || '#64748B',
                      },
                    ]}
                  />
                  <Text style={styles.catLegendTxt}>
                    {CATEGORY_META[c.cat]?.label} {c.pct}%
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* iCloud Sync Status & iCloud Drive File Backup Actions */}
        <View style={styles.icloudFooter}>
          <View style={styles.icloudStatusLeft}>
            <Ionicons
              name={
                icloudSynced || Platform.OS === 'ios'
                  ? 'cloud-done'
                  : 'cloud-outline'
              }
              size={15}
              color="#38BDF8"
            />
            <Text style={styles.icloudStatusTxt}>
              {Platform.OS === 'ios'
                ? '已连接系统提醒事项，可同步续费提醒'
                : 'iPhone 真机将自动同步至 iCloud 账户'}
            </Text>
          </View>
          <View style={styles.icloudActions}>
            <SpringPressable onPress={handleExportICloud}>
              <Text style={styles.icloudLink}>备份云盘</Text>
            </SpringPressable>
            <Text style={{ color: '#475569', fontSize: 11 }}>|</Text>
            <SpringPressable onPress={handleImportICloud}>
              <Text style={styles.icloudLink}>恢复</Text>
            </SpringPressable>
          </View>
        </View>
      </View>

      {/* 2. Category Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterScroll}
      >
        <SpringPressable
          style={[
            styles.filterChip,
            filterCat === 'all' && styles.filterChipActive,
          ]}
          onPress={() => setFilterCat('all')}
        >
          <Text
            style={[
              styles.filterChipTxt,
              filterCat === 'all' && styles.filterChipTxtActive,
            ]}
          >
            全部 ({items.length})
          </Text>
        </SpringPressable>

        {ALL_CATEGORIES.map((cat) => {
          const meta = CATEGORY_META[cat];
          const count = items.filter((x) => x.category === cat).length;
          const active = filterCat === cat;
          return (
            <SpringPressable
              key={cat}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setFilterCat(cat)}
            >
              <Ionicons
                name={meta.icon as any}
                size={13}
                color={active ? '#FFFFFF' : meta.color}
              />
              <Text
                style={[
                  styles.filterChipTxt,
                  active && styles.filterChipTxtActive,
                ]}
              >
                {meta.label}
                {count > 0 ? ` ${count}` : ''}
              </Text>
            </SpringPressable>
          );
        })}
      </ScrollView>

      {/* 3. Subscriptions List */}
      {filteredItems.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="card-outline" size={34} color="#A1A1AA" />
          <Text style={styles.emptyTitle}>还没有订阅项目</Text>
          <Text style={styles.emptySub}>
            点击右上角「记订阅」管理你的云储存、AI
            会员、音乐与健身订阅，自动推算续费日并在扣费前提醒你！
          </Text>
        </View>
      ) : (
        filteredItems.map((sub) => {
          const catMeta = CATEGORY_META[sub.category] || CATEGORY_META.other;
          const sym = CURRENCY_META[sub.currency]?.symbol || '¥';
          const cycLbl = cycleLabel(sub);
          const average =
            sub.cycle === 'lifetime' ? lifetimeAverage(sub) : null;

          return (
            <Animated.View key={sub.id} layout={LinearTransition.duration(180)}>
              <SpringPressable
                style={styles.subCard}
                scaleDown={0.982}
                onPress={() => openEditModal(sub)}
              >
                <View
                  style={[styles.subIconBox, { backgroundColor: catMeta.bg }]}
                >
                  <Ionicons
                    name={catMeta.icon as any}
                    size={20}
                    color={catMeta.color}
                  />
                </View>

                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.subTitleLine}>
                    <Text style={styles.subName} numberOfLines={1}>
                      {sub.name}
                    </Text>
                    <View
                      style={[styles.catBadge, { backgroundColor: catMeta.bg }]}
                    >
                      <Text
                        style={[styles.catBadgeTxt, { color: catMeta.color }]}
                      >
                        {catMeta.label}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.subMetaLine}>
                    {sub.cycle === 'lifetime'
                      ? average === null
                        ? '起始日后开始计算平均月成本'
                        : `平均每月 ${sym}${average.toFixed(2)}`
                      : `下次续费 ${sub.nextDateStr} · 提前 ${sub.remindDaysBefore} 天提醒`}
                  </Text>
                  {participantCount(sub) > 1 ? (
                    <Text style={styles.subStartLine}>
                      {participantCount(sub)} 人合租 · 总额 {sym}
                      {sub.price} · 右侧为本人分摊
                    </Text>
                  ) : null}
                  <Text style={styles.subStartLine}>
                    {sub.cycle === 'lifetime'
                      ? `买断于 ${sub.startDate} · 一次性付款`
                      : `订阅于 ${sub.startDate} · ${cycLbl}扣费`}
                  </Text>
                </View>

                <View style={styles.subRightCol}>
                  <Text style={styles.subPriceTxt}>
                    {sym}
                    {participantCount(sub) > 1
                      ? personalPrice(sub).toFixed(2)
                      : sub.price}
                  </Text>
                  <View
                    style={[
                      styles.countdownPill,
                      sub.daysRemaining === 0
                        ? { backgroundColor: '#FEE2E2' }
                        : sub.isAlert
                          ? { backgroundColor: '#FEF3C7' }
                          : { backgroundColor: '#F4F4F5' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.countdownTxt,
                        sub.daysRemaining === 0
                          ? { color: '#DC2626' }
                          : sub.isAlert
                            ? { color: '#D97706' }
                            : { color: '#52525B' },
                      ]}
                    >
                      {sub.cycle === 'lifetime'
                        ? '已买断'
                        : sub.daysRemaining === 0
                          ? '今天续费!'
                          : `剩 ${sub.daysRemaining} 天`}
                    </Text>
                  </View>
                </View>
              </SpringPressable>
            </Animated.View>
          );
        })
      )}

      {/* Add / Edit Subscription Modal */}
      <KeyboardAwareSheet
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        header={
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editingId ? '编辑订阅项目' : '添加付费订阅'}
            </Text>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
            >
              {editingId && (
                <SpringPressable
                  onPress={() => {
                    const found = items.find((x) => x.id === editingId);
                    if (found) handleDelete(found);
                  }}
                >
                  <Ionicons name="trash-outline" size={21} color="#EF4444" />
                </SpringPressable>
              )}
              <SpringPressable onPress={() => setModalOpen(false)}>
                <Ionicons name="close-circle" size={26} color="#A1A1AA" />
              </SpringPressable>
            </View>
          </View>
        }
        footer={
          <SpringPressable style={styles.saveMainBtn} onPress={handleSave}>
            <Ionicons name="cloud-upload-outline" size={18} color="#FFFFFF" />
            <Text style={styles.saveMainBtnTxt}>保存并同步至 iCloud</Text>
          </SpringPressable>
        }
      >
        <View style={{ gap: 11, paddingBottom: 6 }}>
          {/* Quick Preset Templates */}
          {!editingId && (
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>常用订阅一键填入</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <View style={{ flexDirection: 'row', gap: 7 }}>
                  {PRESET_TEMPLATES.map((tpl) => (
                    <SpringPressable
                      key={tpl.name}
                      style={styles.tplChip}
                      onPress={() => {
                        setName(tpl.name);
                        setPrice(tpl.price);
                        setCurrency(tpl.currency);
                        setCycle(tpl.cycle);
                        setCategory(tpl.category);
                      }}
                    >
                      <Text style={styles.tplChipTxt}>{tpl.name}</Text>
                    </SpringPressable>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          <Text style={styles.fieldLabel}>服务名称</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="如：iCloud+、Apple Music 日区、ChatGPT"
            placeholderTextColor="#A1A1AA"
          />

          {/* Price + Currency (CNY / USD / HKD / JPY) */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 0.95 }}>
              <Text style={styles.fieldLabel}>
                {cycle === 'lifetime' ? '买断总金额' : '每周期总金额'}
              </Text>
              <TextInput
                style={[styles.input, { marginTop: 5 }]}
                value={price}
                onChangeText={setPrice}
                keyboardType="decimal-pad"
                placeholder={currency === 'JPY' ? '如 1080' : '例如 21'}
                placeholderTextColor="#A1A1AA"
              />
            </View>
            <View style={{ flex: 1.45 }}>
              <Text style={styles.fieldLabel}>币种（含日区 JP¥）</Text>
              <View style={styles.currRow}>
                {(['CNY', 'USD', 'HKD', 'JPY'] as SubscriptionCurrency[]).map(
                  (c) => (
                    <SpringPressable
                      key={c}
                      style={[
                        styles.currBtn,
                        currency === c && styles.currBtnActive,
                      ]}
                      onPress={() => setCurrency(c)}
                    >
                      <Text
                        style={[
                          styles.currBtnTxt,
                          currency === c && styles.currBtnTxtActive,
                        ]}
                      >
                        {CURRENCY_META[c].symbol}
                      </Text>
                    </SpringPressable>
                  ),
                )}
              </View>
            </View>
          </View>

          <Text style={styles.fieldLabel}>费用分摊</Text>
          <View style={styles.chipWrapGrid}>
            {(
              [
                ['1', '独享'],
                ['2', '合租'],
              ] as const
            ).map(([count, label]) => {
              const active = count === '1' ? !isShared : isShared;
              return (
                <SpringPressable
                  key={count}
                  style={[styles.optionPill, active && styles.optionPillDark]}
                  onPress={() => setIsShared(count !== '1')}
                >
                  <Text
                    style={[
                      styles.optionPillTxt,
                      active && { color: '#FFFFFF' },
                    ]}
                  >
                    {label}
                  </Text>
                </SpringPressable>
              );
            })}
          </View>
          {isShared ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.fieldLabel}>总人数（包含自己）</Text>
              <TextInput
                style={styles.input}
                accessibilityLabel="合租总人数（包含自己）"
                value={shareCount}
                onChangeText={setShareCount}
                keyboardType="number-pad"
                maxLength={3}
                placeholder="例如 4"
              />
              <Text style={styles.subStartLine}>
                {validShareCount({ shareCount: totalParticipants }) &&
                price.trim() !== '' &&
                Number.isFinite(Number(price.replace(',', '.'))) &&
                Number(price.replace(',', '.')) >= 0
                  ? `每人分摊 ${CURRENCY_META[currency].symbol}${personalPrice({ price: Number(price.replace(',', '.')), shareCount: totalParticipants }).toFixed(2)} / ${cycle === 'lifetime' ? '一次买断' : cycleLabel({ cycle, cycleCount: Number(cycleCount), cycleUnit })}`
                  : '请输入有效总金额和整数人数'}
              </Text>
            </View>
          ) : null}
          <Text style={styles.subStartLine}>
            金额填写整份价格，月度预算、提醒及买断平均月成本按你的份额计算。
          </Text>

          {/* Category Selection */}
          <Text style={styles.fieldLabel}>分类类型</Text>
          <View style={styles.chipWrapGrid}>
            {ALL_CATEGORIES.map((cat) => {
              const m = CATEGORY_META[cat];
              const active = category === cat;
              return (
                <SpringPressable
                  key={cat}
                  style={[
                    styles.optionPill,
                    active && {
                      backgroundColor: m.color,
                      borderColor: m.color,
                    },
                  ]}
                  onPress={() => setCategory(cat)}
                >
                  <Ionicons
                    name={m.icon as any}
                    size={13}
                    color={active ? '#FFFFFF' : m.color}
                  />
                  <Text
                    style={[
                      styles.optionPillTxt,
                      active && { color: '#FFFFFF' },
                    ]}
                  >
                    {m.label}
                  </Text>
                </SpringPressable>
              );
            })}
          </View>

          {/* Billing Cycle */}
          <Text style={styles.fieldLabel}>订阅周期</Text>
          <View style={styles.chipWrapGrid}>
            {ALL_CYCLES.map((cyc) => {
              const active = cycle === cyc;
              return (
                <SpringPressable
                  key={cyc}
                  style={[styles.optionPill, active && styles.optionPillDark]}
                  onPress={() => setCycle(cyc)}
                >
                  <Text
                    style={[
                      styles.optionPillTxt,
                      active && { color: '#FFFFFF' },
                    ]}
                  >
                    {CYCLE_META[cyc].label}
                  </Text>
                </SpringPressable>
              );
            })}
          </View>

          {cycle === 'custom' ? (
            <View style={styles.chipWrapGrid}>
              <Text style={styles.fieldLabel}>每</Text>
              <TextInput
                style={[styles.input, { width: 80 }]}
                accessibilityLabel="周期数量"
                value={cycleCount}
                onChangeText={setCycleCount}
                keyboardType="number-pad"
                maxLength={3}
              />
              {(['month', 'year'] as const).map((unit) => (
                <SpringPressable
                  key={unit}
                  style={[
                    styles.optionPill,
                    cycleUnit === unit && styles.optionPillDark,
                  ]}
                  onPress={() => setCycleUnit(unit)}
                >
                  <Text
                    style={[
                      styles.optionPillTxt,
                      cycleUnit === unit && { color: '#FFF' },
                    ]}
                  >
                    {unit === 'month' ? '月' : '年'}
                  </Text>
                </SpringPressable>
              ))}
            </View>
          ) : null}
          {cycle === 'lifetime' ? (
            <Text style={styles.subStartLine}>
              买断不计入每月固定续费。平均月成本按起始日至今的实际天数折算，每月按
              30.44 天，不足 1 个月按 1 个月计算。
            </Text>
          ) : null}
          {/* Start Date + Live Calculated Next Billing Date */}
          <View style={styles.dateRowBox}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>订阅起始日 (YYYY-MM-DD)</Text>
              <TextInput
                style={[styles.input, { marginTop: 5 }]}
                value={startDate}
                onChangeText={setStartDate}
                placeholder="2026-11-28"
                placeholderTextColor="#A1A1AA"
              />
            </View>
            <View style={styles.nextPreviewBox}>
              <Text style={styles.nextPreviewLbl}>
                {cycle === 'lifetime' ? '买断平均月成本' : '推算下次续费'}
              </Text>
              <Text style={styles.nextPreviewDate}>
                {cycle === 'lifetime'
                  ? (() => {
                      const avg = lifetimeAverage({
                        price: Number(price.replace(',', '.')),
                        startDate,
                        shareCount: totalParticipants,
                      });
                      return validShareCount({
                        shareCount: totalParticipants,
                      }) &&
                        price.trim() !== '' &&
                        Number.isFinite(Number(price.replace(',', '.'))) &&
                        avg !== null
                        ? `${CURRENCY_META[currency].symbol}${avg.toFixed(2)}`
                        : '--';
                    })()
                  : (previewNext?.nextDateStr ?? '--')}
              </Text>
              <Text style={styles.nextPreviewRem}>
                {cycle === 'lifetime'
                  ? '一次性付款，无需续费'
                  : previewNext
                    ? `还有 ${previewNext.daysRemaining} 天`
                    : '请填写有效日期与周期'}
              </Text>
            </View>
          </View>

          {/* Remind Days Before */}
          {cycle !== 'lifetime' ? (
            <>
              <Text style={styles.fieldLabel}>续费前几天锁屏提醒我？</Text>
              <View style={styles.chipWrapGrid}>
                {REMIND_OPTIONS.map((d) => {
                  const active = remindDays === d;
                  return (
                    <SpringPressable
                      key={d}
                      style={[
                        styles.optionPill,
                        active && styles.optionPillDark,
                      ]}
                      onPress={() => setRemindDays(d)}
                    >
                      <Text
                        style={[
                          styles.optionPillTxt,
                          active && { color: '#FFFFFF' },
                        ]}
                      >
                        提前 {d} 天
                      </Text>
                    </SpringPressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
      </KeyboardAwareSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
    paddingBottom: 24,
  },
  heroCard: {
    backgroundColor: '#1E222B',
    borderRadius: 22,
    padding: 18,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLbl: {
    fontSize: 12.5,
    color: '#94A3B8',
    fontWeight: '600',
  },
  heroPriceLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 4,
  },
  heroYen: {
    fontSize: 20,
    fontWeight: '700',
    color: '#F8FAFC',
    marginRight: 2,
  },
  heroBigNum: {
    fontSize: 34,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.8,
  },
  heroPerMo: {
    fontSize: 13,
    color: '#94A3B8',
    marginLeft: 4,
  },
  heroYearSub: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 4,
  },
  addBtn: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  addBtnTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#18181B',
  },
  catStackedBar: {
    flexDirection: 'row',
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
    gap: 2,
  },
  catLegendWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  catLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 3.5,
  },
  catLegendTxt: {
    fontSize: 11,
    color: '#CBD5E1',
  },
  icloudFooter: {
    marginTop: 14,
    paddingTop: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  icloudStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  icloudStatusTxt: {
    fontSize: 11.5,
    color: '#94A3B8',
    flexShrink: 1,
  },
  icloudActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  icloudLink: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#38BDF8',
  },
  filterScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7.5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  filterChipActive: {
    backgroundColor: '#1E222B',
  },
  filterChipTxt: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#3F3F46',
  },
  filterChipTxtActive: {
    color: '#FFFFFF',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#18181B',
  },
  emptySub: {
    fontSize: 12.5,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 19,
  },
  subCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 19,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.035)',
  },
  subIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  subName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#18181B',
    flexShrink: 1,
  },
  catBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  catBadgeTxt: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  subMetaLine: {
    fontSize: 12.5,
    color: '#3F3F46',
    fontWeight: '500',
  },
  subStartLine: {
    fontSize: 11,
    color: '#A1A1AA',
  },
  subRightCol: {
    alignItems: 'flex-end',
    gap: 5,
  },
  subPriceTxt: {
    fontSize: 17,
    fontWeight: '800',
    color: '#18181B',
  },
  countdownPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  countdownTxt: {
    fontSize: 11,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.36)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 10,
  },
  grabber: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#E4E4E7',
    alignSelf: 'center',
    marginBottom: 2,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#18181B',
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#3F3F46',
  },
  tplChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  tplChipTxt: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  input: {
    backgroundColor: '#F4F4F5',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
    color: '#18181B',
  },
  currRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 5,
  },
  currBtn: {
    flex: 1,
    backgroundColor: '#F4F4F5',
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: 'center',
  },
  currBtnActive: {
    backgroundColor: '#1E222B',
  },
  currBtnTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#52525B',
  },
  currBtnTxtActive: {
    color: '#FFFFFF',
  },
  chipWrapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  optionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 11,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  optionPillDark: {
    backgroundColor: '#1E222B',
    borderColor: '#1E222B',
  },
  optionPillTxt: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  dateRowBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  nextPreviewBox: {
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: 'center',
  },
  nextPreviewLbl: {
    fontSize: 10.5,
    color: '#4F46E5',
    fontWeight: '600',
  },
  nextPreviewDate: {
    fontSize: 13,
    fontWeight: '800',
    color: '#312E81',
    marginTop: 1,
  },
  nextPreviewRem: {
    fontSize: 10.5,
    color: '#6366F1',
  },
  saveMainBtn: {
    backgroundColor: '#1E222B',
    borderRadius: 15,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveMainBtnTxt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
