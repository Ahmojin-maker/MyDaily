import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  Switch,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown, LinearTransition, SlideInDown } from 'react-native-reanimated';
import type { GarminDailyData, GarminWorkoutItem } from '../types';
import { logHydrationToGarmin, logWeightToGarmin } from '../services/api';
import { OvernightStatusCard } from './OvernightStatusCard';
import { SpringPressable } from './SpringPressable';

interface Props {
  health: GarminDailyData | null;
  onRefreshHealth?: () => void;
  onOpenWorkoutDetail?: (activityId: string) => void;
}

const ZONE_COLORS: Record<number, string> = {
  1: '#94A3B8', // Z1 Warmup
  2: '#3B82F6', // Z2 Fat burn
  3: '#10B981', // Z3 Aerobic
  4: '#F59E0B', // Z4 Threshold
  5: '#EF4444', // Z5 Max
};

function fmtMins(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '0分';
  const mins = Math.round(seconds / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}小时${m}分` : `${m}分`;
}

function workoutIconName(typeKey: string): keyof typeof Ionicons.glyphMap {
  if (typeKey.includes('run')) return 'walk';
  if (typeKey.includes('bik') || typeKey.includes('cycl')) return 'bicycle';
  if (typeKey.includes('strength')) return 'barbell';
  if (typeKey.includes('swim')) return 'water';
  return 'fitness';
}

const WorkoutRow: React.FC<{
  w: GarminWorkoutItem;
  isToday: boolean;
  showBorder: boolean;
  onOpenDetail?: (id: string) => void;
}> = ({ w, isToday, showBorder, onOpenDetail }) => {
  const hasDetails =
    (w.hr_zones && w.hr_zones.length > 0) ||
    (w.strength_sets && w.strength_sets.length > 0);
  const [open, setOpen] = useState(false);

  return (
    <Animated.View
      layout={LinearTransition.springify().damping(22).stiffness(260)}
      style={[styles.workoutWrap, showBorder && styles.workoutBorder]}
    >
      <SpringPressable
        style={styles.workoutRow}
        scaleDown={0.985}
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          if (onOpenDetail && w.id) {
            onOpenDetail(w.id);
          } else if (hasDetails) {
            setOpen((v) => !v);
          }
        }}
      >
        <View style={[styles.workoutIconCircle, isToday && { backgroundColor: '#ECFDF5' }]}>
          <Ionicons
            name={workoutIconName(w.type_key)}
            size={18}
            color={isToday ? '#059669' : '#4F46E5'}
          />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={styles.workoutTopLine}>
            <Text style={styles.workoutName} numberOfLines={1}>
              {w.name}
            </Text>
            {isToday ? (
              <View style={styles.todayTag}>
                <Text style={styles.todayTagTxt}>今日 {w.start_time}</Text>
              </View>
            ) : (
              <Text style={styles.workoutDateTxt}>
                {w.date.slice(5)} {w.start_time}
              </Text>
            )}
            <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
          </View>
          <Text style={styles.workoutSummary}>{w.summary_line}</Text>
          {(w.max_hr || w.training_load || w.vo2max) && (
            <Text style={styles.workoutSubMeta}>
              {[
                `时长 ${w.duration_text}`,
                w.max_hr ? `峰值心率 ${w.max_hr}` : null,
                w.training_load ? `训练负荷 ${w.training_load}` : null,
                w.vo2max ? `VO2Max ${w.vo2max}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          )}
        </View>
      </SpringPressable>

      {/* Expandable HR Zones & Strength Exercise Sets */}
      {open && hasDetails && (
        <Animated.View
          entering={FadeInDown.duration(180)}
          style={styles.detailDrawer}
        >
          {w.hr_zones && w.hr_zones.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={styles.drawerTitle}>❤️ 心率区间分布（Z2/Z3 为黄金燃脂有氧区）</Text>
              <View style={styles.zoneStackedBar}>
                {w.hr_zones.map((z) =>
                  z.percent > 0 ? (
                    <View
                      key={z.zone}
                      style={{
                        flex: Math.max(z.percent, 2),
                        backgroundColor: ZONE_COLORS[z.zone] || '#94A3B8',
                      }}
                    />
                  ) : null
                )}
              </View>
              <View style={styles.zoneListWrap}>
                {w.hr_zones.map((z) => (
                  <View key={z.zone} style={styles.zoneLineItem}>
                    <View
                      style={[
                        styles.zoneDot,
                        { backgroundColor: ZONE_COLORS[z.zone] || '#94A3B8' },
                      ]}
                    />
                    <Text style={styles.zoneLbl}>
                      {z.label}
                      {z.low_bpm ? ` (${z.low_bpm}+)` : ''}
                    </Text>
                    <Text style={styles.zoneDur}>{z.duration_text}</Text>
                    <Text style={styles.zonePct}>{z.percent}%</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {w.strength_sets && w.strength_sets.length > 0 && (
            <View style={{ gap: 5, marginTop: w.hr_zones?.length ? 8 : 0 }}>
              <Text style={styles.drawerTitle}>🏋️ 力量训练细分动作与重量</Text>
              {w.strength_sets.map((s) => (
                <View key={s.set_no} style={styles.setRow}>
                  <Text style={styles.setNum}>第 {s.set_no} 组</Text>
                  <Text style={styles.setEx}>{s.exercise}</Text>
                  <Text style={styles.setWeight}>
                    {s.weight_kg != null ? `${s.weight_kg} kg` : '自重'} × {s.reps ?? '--'} 次
                  </Text>
                </View>
              ))}
            </View>
          )}
        </Animated.View>
      )}
    </Animated.View>
  );
};

export const HealthDetailView: React.FC<Props> = ({
  health,
  onRefreshHealth,
  onOpenWorkoutDetail,
}) => {
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [syncShortcut, setSyncShortcut] = useState(true);
  const [showShortcutGuide, setShowShortcutGuide] = useState(false);
  const [savingWeight, setSavingWeight] = useState(false);
  const [addingWater, setAddingWater] = useState(false);

  if (!health) {
    return (
      <View style={styles.emptyCard}>
        <Ionicons name="watch-outline" size={36} color="#A1A1AA" />
        <Text style={styles.emptyTitle}>暂未拉取到佳明手表数据</Text>
        <Text style={styles.emptySub}>请下拉刷新或点击右上角设置检查云端连接</Text>
      </View>
    );
  }

  const {
    sleep,
    body_battery: bb,
    heart,
    activity,
    body,
    training_recovery: rec,
    race_predictions: race,
    hydration,
    gear,
  } = health;

  const workoutsList =
    health.recent_workouts && health.recent_workouts.length > 0
      ? health.recent_workouts
      : health.today_workouts || [];

  const totalStageSec =
    (sleep.deep_seconds || 0) +
    (sleep.light_seconds || 0) +
    (sleep.rem_seconds || 0) +
    (sleep.awake_seconds || 0);

  const stepPct =
    activity.steps && activity.step_goal
      ? Math.min(100, Math.round((activity.steps / activity.step_goal) * 100))
      : 0;

  const waterPct =
    hydration && hydration.goal_ml > 0
      ? Math.min(100, Math.round((hydration.intake_ml / hydration.goal_ml) * 100))
      : 0;

  const handleAddWater = async (ml: number) => {
    try {
      setAddingWater(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      await logHydrationToGarmin(ml, health.date);
      onRefreshHealth?.();
    } catch (err: any) {
      Alert.alert('记录饮水失败', err?.message || '请稍后重试');
    } finally {
      setAddingWater(false);
    }
  };

  const handleSaveWeight = async () => {
    const num = parseFloat(weightInput.replace(',', '.'));
    if (Number.isNaN(num) || num <= 25 || num >= 250) {
      Alert.alert('请输入有效体重', '例如 81.5（单位：kg）');
      return;
    }
    try {
      setSavingWeight(true);
      await logWeightToGarmin(num);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setWeightModalOpen(false);
      setWeightInput('');
      onRefreshHealth?.();

      if (syncShortcut && Platform.OS === 'ios') {
        const shortcutUrl = `shortcuts://run-shortcut?name=${encodeURIComponent(
          'MyDaily同步体重'
        )}&input=text&text=${encodeURIComponent(String(num))}`;
        const canOpen = await Linking.canOpenURL(shortcutUrl);
        if (canOpen) {
          await Linking.openURL(shortcutUrl);
          return;
        }
      }
      Alert.alert('已同步至佳明！', `最新体重 ${num} kg 已写入佳明中国区。`);
    } catch (err: any) {
      Alert.alert('记录失败', err?.message || '请稍后重试');
    } finally {
      setSavingWeight(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. Garmin Overnight Vitals Baseline Range */}
      <OvernightStatusCard overnight={health.overnight_status} compact={false} />

      {/* 2. Fat-Loss TDEE, Recovery Time & Weight Sync Card */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="flame" size={18} color="#EA580C" />
          <Text style={styles.cardTitle}>减脂热量、恢复时间与体重</Text>
          <SpringPressable
            style={styles.recordWeightPill}
            onPress={() => {
              setWeightInput(body?.weight_kg ? String(body.weight_kg) : '');
              setWeightModalOpen(true);
            }}
          >
            <Ionicons name="scale-outline" size={14} color="#FFFFFF" />
            <Text style={styles.recordWeightTxt}>记体重</Text>
          </SpringPressable>
        </View>

        <View style={styles.statGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>
              {body?.total_kcal ?? Math.round(activity.total_kcal || 0)}
            </Text>
            <Text style={styles.statLbl}>今日总消耗</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: '#059669' }]}>
              {body?.fat_loss_intake_target_kcal ?? '--'}
            </Text>
            <Text style={styles.statLbl}>减脂建议摄入</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: '#4F46E5' }]}>
              {rec?.recovery_hours != null ? `${rec.recovery_hours}h` : '--'}
            </Text>
            <Text style={styles.statLbl}>完全恢复需</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{body?.weight_kg ?? '--'}</Text>
            <Text style={styles.statLbl}>体重 (kg)</Text>
          </View>
        </View>
        <Text style={styles.footnote}>
          基础代谢 {body?.bmr_kcal ?? '--'} + 活动 {body?.active_kcal ?? 0} 千卡
          {rec?.acute_load ? ` · 急性负荷 ${rec.acute_load} (${rec.load_feedback || '正常'})` : ''}
          {body?.bmi ? ` · BMI ${body.bmi}` : ''}
          {body?.fitness_age ? ` · 体能年龄 ${body.fitness_age}岁` : ''}
        </Text>
      </View>

      {/* 3. Garmin Workouts (Tap to open Full GPS Route + Splits + Curves Detail Modal) */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="barbell" size={18} color="#4F46E5" />
          <Text style={styles.cardTitle}>佳明运动记录（点击查看路线/分段/曲线）</Text>
        </View>
        {workoutsList.length === 0 ? (
          <Text style={styles.footnote}>暂无近期运动记录，戴佳明跑步或健身后会自动同步过来</Text>
        ) : (
          workoutsList.map((w, idx) => (
            <WorkoutRow
              key={w.id || String(idx)}
              w={w}
              isToday={w.date === health.date}
              showBorder={idx > 0}
              onOpenDetail={onOpenWorkoutDetail}
            />
          ))
        )}
      </View>

      {/* 4. Race Time Predictions (5K / 10K / Half / Marathon) */}
      {race && (race.time_5k || race.time_10k) && (
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="trophy" size={18} color="#F59E0B" />
            <Text style={styles.cardTitle}>跑步完赛成绩预测</Text>
            {body?.vo2max != null && (
              <View style={styles.scoreBadge}>
                <Text style={styles.scoreBadgeTxt}>VO2Max {body.vo2max}</Text>
              </View>
            )}
          </View>
          <View style={styles.statGrid}>
            <View style={styles.statBox}>
              <Text style={styles.raceVal}>{race.time_5k || '--'}</Text>
              <Text style={styles.statLbl}>5 公里</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.raceVal}>{race.time_10k || '--'}</Text>
              <Text style={styles.statLbl}>10 公里</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.raceVal}>{race.time_half || '--'}</Text>
              <Text style={styles.statLbl}>半程马拉松</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.raceVal}>{race.time_full || '--'}</Text>
              <Text style={styles.statLbl}>全程马拉松</Text>
            </View>
          </View>
          <Text style={styles.footnote}>
            减脂期随着体重下降与心肺提升，你的预测完赛用时会持续缩短！
          </Text>
        </View>
      )}

      {/* 5. Hydration & Sweat Loss Tracker + Quick Add */}
      {hydration && (
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="water" size={18} color="#0EA5E9" />
            <Text style={styles.cardTitle}>今日饮水与运动出汗流失</Text>
            <View style={styles.waterBtnGroup}>
              <SpringPressable
                style={styles.waterAddPill}
                onPress={() => handleAddWater(250)}
                disabled={addingWater}
              >
                <Text style={styles.waterAddTxt}>+250ml</Text>
              </SpringPressable>
              <SpringPressable
                style={styles.waterAddPill}
                onPress={() => handleAddWater(500)}
                disabled={addingWater}
              >
                <Text style={styles.waterAddTxt}>+500ml</Text>
              </SpringPressable>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${waterPct}%`, backgroundColor: '#0EA5E9' },
              ]}
            />
          </View>
          <View style={[styles.legendRow, { marginTop: 10 }]}>
            <Text style={styles.legendTxt}>
              已喝：{hydration.intake_ml} / {hydration.goal_ml} ml ({waterPct}%)
            </Text>
            <Text style={styles.legendTxt}>
              💦 运动出汗流失：{hydration.sweat_loss_ml} ml
            </Text>
          </View>
        </View>
      )}

      {/* 6. Running Shoes / Gear Lifespan */}
      {gear && gear.length > 0 && (
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="footsteps" size={18} color="#EC4899" />
            <Text style={styles.cardTitle}>跑鞋与装备寿命追踪</Text>
          </View>
          {gear.map((g, i) => {
            const pct = g.percent_used ?? 0;
            const nearLimit = pct >= 80;
            return (
              <View key={g.uuid || String(i)} style={{ gap: 6, marginTop: i > 0 ? 12 : 0 }}>
                <View style={styles.legendRow}>
                  <Text style={styles.gearNameTxt}>👟 {g.name}</Text>
                  <Text style={[styles.gearKmTxt, nearLimit && { color: '#D97706' }]}>
                    {g.distance_km} / {g.max_km ?? '--'} km ({pct}%)
                  </Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${pct}%`,
                        backgroundColor: nearLimit ? '#F59E0B' : '#EC4899',
                      },
                    ]}
                  />
                </View>
                <Text style={styles.footnote}>
                  已陪伴你完成 {g.activities_count} 次训练
                  {nearLimit ? ' · 里程已超 80%，留意中底缓震衰减保护膝盖' : ''}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {/* 7. Sleep Stages & Naps */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="bed" size={18} color="#6366F1" />
          <Text style={styles.cardTitle}>睡眠结构与午睡小睡</Text>
          {!!sleep.nap_minutes && sleep.nap_minutes > 0 && (
            <View style={[styles.scoreBadge, { backgroundColor: '#ECFDF5' }]}>
              <Text style={[styles.scoreBadgeTxt, { color: '#059669' }]}>
                小睡 {sleep.nap_minutes}分
              </Text>
            </View>
          )}
          {sleep.score != null && (
            <View style={styles.scoreBadge}>
              <Text style={styles.scoreBadgeTxt}>{sleep.score} 分</Text>
            </View>
          )}
        </View>
        <Text style={styles.sleepHeadline}>
          {sleep.duration_text || '暂无睡眠记录'}{' '}
          <Text style={styles.sleepSub}>
            （{sleep.sleep_start || '--:--'} 入睡 → {sleep.wake_time || '--:--'} 起床）
          </Text>
        </Text>

        {totalStageSec > 0 && (
          <>
            <View style={styles.stageBar}>
              <View style={{ flex: sleep.deep_seconds || 1, backgroundColor: '#4338CA' }} />
              <View style={{ flex: sleep.light_seconds || 1, backgroundColor: '#818CF8' }} />
              <View style={{ flex: sleep.rem_seconds || 1, backgroundColor: '#C084FC' }} />
              <View style={{ flex: Math.max(sleep.awake_seconds || 0, 1), backgroundColor: '#FBBF24' }} />
            </View>
            <View style={styles.legendRow}>
              <Text style={styles.legendTxt}>🟣 深睡 {fmtMins(sleep.deep_seconds)}</Text>
              <Text style={styles.legendTxt}>🔵 浅睡 {fmtMins(sleep.light_seconds)}</Text>
              <Text style={styles.legendTxt}>🩷 REM {fmtMins(sleep.rem_seconds)}</Text>
              <Text style={styles.legendTxt}>🟡 清醒 {fmtMins(sleep.awake_seconds)}</Text>
            </View>
          </>
        )}
        <Text style={[styles.footnote, { marginTop: 8 }]}>
          {sleep.nap_minutes && sleep.nap_minutes > 0
            ? `今日已记录白天小睡 ${sleep.nap_minutes} 分钟`
            : '今日暂无午睡小睡记录'}
        </Text>
      </View>

      {/* 8. Body Battery, Heart & Sedentary Activity */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="walk" size={18} color="#10B981" />
          <Text style={styles.cardTitle}>日常步数、久坐与心率</Text>
          <Text style={styles.stepGoalTxt}>{stepPct}% 达标</Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${stepPct}%` }]} />
        </View>
        <View style={[styles.legendRow, { marginTop: 10 }]}>
          <Text style={styles.legendTxt}>
            步数：{activity.steps?.toLocaleString() ?? '--'} / {activity.step_goal?.toLocaleString() ?? '--'}
          </Text>
          <Text style={styles.legendTxt}>
            🪑 今日久坐：{activity.sedentary_hours ?? body?.sedentary_hours ?? '--'} 小时
          </Text>
          <Text style={styles.legendTxt}>
            ❤️ 静息 {heart.resting_hr ?? '--'} / HRV {heart.hrv_last_night_avg ?? '--'}
          </Text>
        </View>
      </View>

      {/* Weight Logger Modal (Garmin Direct + iOS Shortcut -> Apple Health -> 训记) */}
      <Modal
        visible={weightModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setWeightModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              setWeightModalOpen(false);
            }}
          />
          <Animated.View
            entering={SlideInDown.springify().damping(24).stiffness(280)}
            style={styles.modalSheet}
          >
            <View style={styles.grabber} />
            <View style={styles.titleRow}>
              <Text style={styles.cardTitle}>记录体重 · 三端同步 (kg)</Text>
              <SpringPressable onPress={() => setWeightModalOpen(false)}>
                <Ionicons name="close-circle" size={26} color="#A1A1AA" />
              </SpringPressable>
            </View>
            <TextInput
              style={styles.weightInput}
              value={weightInput}
              onChangeText={setWeightInput}
              keyboardType="decimal-pad"
              placeholder="例如 82.3"
              placeholderTextColor="#A1A1AA"
              autoFocus
            />

            {Platform.OS === 'ios' && (
              <View style={styles.shortcutSwitchBox}>
                <View style={styles.shortcutRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.shortcutTitle}>同时自动写入「苹果健康 → 训记」</Text>
                    <Text style={styles.shortcutSub}>
                      通过 iOS 官方快捷指令免开发者证书直写 HealthKit
                    </Text>
                  </View>
                  <Switch
                    value={syncShortcut}
                    onValueChange={setSyncShortcut}
                    trackColor={{ false: '#E4E4E7', true: '#10B981' }}
                  />
                </View>

                <SpringPressable
                  onPress={() => setShowShortcutGuide((v) => !v)}
                  style={{ marginTop: 6 }}
                >
                  <Text style={styles.guideLink}>
                    {showShortcutGuide
                      ? '▲ 收起首次 20 秒快捷指令配置说明'
                      : '▼ 首次使用？点此看 20 秒配好「MyDaily同步体重」快捷指令'}
                  </Text>
                </SpringPressable>

                {showShortcutGuide && (
                  <View style={styles.guideSteps}>
                    <Text style={styles.guideTxt}>
                      1. 打开 iPhone 自带「快捷指令」App 点右上角 + 新建，改名为：MyDaily同步体重{'\n'}
                      2. 搜索添加动作「记录健康样本」➔ 类型选「体重」➔ 数值长按选择「快捷指令输入」，单位选 kg 保存。{'\n'}
                      3. 在「训记 App → 我的 → 身体数据」开启同步苹果健康。以后在这输一次体重，佳明+苹果健康+训记三端秒同步！
                    </Text>
                  </View>
                )}
              </View>
            )}

            <SpringPressable
              style={styles.saveWeightBtn}
              onPress={handleSaveWeight}
              disabled={savingWeight}
            >
              {savingWeight ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveWeightBtnTxt}>
                  {syncShortcut && Platform.OS === 'ios'
                    ? '保存（同步佳明 + 苹果健康/训记）'
                    : '保存并同步至佳明'}
                </Text>
              )}
            </SpringPressable>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
    paddingBottom: 20,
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
    fontWeight: '600',
    color: '#27272A',
  },
  emptySub: {
    fontSize: 13,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 19,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#18181B',
    flex: 1,
  },
  recordWeightPill: {
    backgroundColor: '#1E222B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  recordWeightTxt: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  workoutWrap: {
    paddingVertical: 10,
  },
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
  },
  workoutBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F4F4F5',
  },
  workoutIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  workoutTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  workoutName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#18181B',
    flex: 1,
  },
  todayTag: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  todayTagTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
  },
  workoutDateTxt: {
    fontSize: 11.5,
    color: '#A1A1AA',
  },
  workoutSummary: {
    fontSize: 13,
    fontWeight: '600',
    color: '#3F3F46',
  },
  workoutSubMeta: {
    fontSize: 11.5,
    color: '#71717A',
  },
  detailDrawer: {
    marginTop: 10,
    marginLeft: 45,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 11,
  },
  drawerTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 2,
  },
  zoneStackedBar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    gap: 1.5,
  },
  zoneListWrap: {
    gap: 4,
    marginTop: 4,
  },
  zoneLineItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  zoneDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  zoneLbl: {
    fontSize: 11.5,
    color: '#334155',
    flex: 1,
  },
  zoneDur: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  zonePct: {
    fontSize: 11.5,
    color: '#1E293B',
    fontWeight: '700',
    width: 38,
    textAlign: 'right',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    gap: 8,
  },
  setNum: {
    fontSize: 11.5,
    color: '#94A3B8',
    width: 44,
  },
  setEx: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E293B',
    flex: 1,
  },
  setWeight: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#4F46E5',
  },
  scoreBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  scoreBadgeTxt: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#4F46E5',
  },
  statGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statVal: {
    fontSize: 18.5,
    fontWeight: '700',
    color: '#18181B',
  },
  raceVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#18181B',
  },
  statLbl: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 3,
  },
  footnote: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 2,
    lineHeight: 17,
  },
  waterBtnGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  waterAddPill: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 10,
  },
  waterAddTxt: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0284C7',
  },
  gearNameTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#18181B',
  },
  gearKmTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#52525B',
  },
  sleepHeadline: {
    fontSize: 18,
    fontWeight: '700',
    color: '#18181B',
    marginBottom: 10,
  },
  sleepSub: {
    fontSize: 12.5,
    fontWeight: '400',
    color: '#71717A',
  },
  stageBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    gap: 2,
    marginBottom: 10,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  legendTxt: {
    fontSize: 11.5,
    color: '#52525B',
  },
  stepGoalTxt: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#059669',
  },
  progressTrack: {
    height: 9,
    backgroundColor: '#F4F4F5',
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 5,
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
    gap: 10,
  },
  grabber: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#E4E4E7',
    alignSelf: 'center',
    marginBottom: 4,
  },
  weightInput: {
    backgroundColor: '#F4F4F5',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 22,
    fontWeight: '700',
    color: '#18181B',
    textAlign: 'center',
  },
  shortcutSwitchBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EEF2F6',
  },
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  shortcutTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  shortcutSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  guideLink: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4F46E5',
  },
  guideSteps: {
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 9,
  },
  guideTxt: {
    fontSize: 11.5,
    color: '#475569',
    lineHeight: 17.5,
  },
  saveWeightBtn: {
    backgroundColor: '#1E222B',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  saveWeightBtnTxt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
