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
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { SlideInDown } from 'react-native-reanimated';
import type { GarminDailyData, GarminWorkoutItem } from '../types';
import { logWeightToGarmin } from '../services/api';
import { OvernightStatusCard } from './OvernightStatusCard';
import { SpringPressable } from './SpringPressable';

interface Props {
  health: GarminDailyData | null;
  onRefreshHealth?: () => void;
}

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

const WorkoutRow: React.FC<{ w: GarminWorkoutItem; isToday: boolean; showBorder: boolean }> = ({
  w,
  isToday,
  showBorder,
}) => (
  <View style={[styles.workoutRow, showBorder && styles.workoutBorder]}>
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
      </View>
      <Text style={styles.workoutSummary}>{w.summary_line}</Text>
      {(w.max_hr || w.training_load || w.vo2max) && (
        <Text style={styles.workoutSubMeta}>
          {[
            `时长 ${w.duration_text}`,
            w.max_hr ? `峰值心率 ${w.max_hr}` : null,
            w.training_load ? `负荷 ${w.training_load}` : null,
            w.vo2max ? `VO2Max ${w.vo2max}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      )}
    </View>
  </View>
);

export const HealthDetailView: React.FC<Props> = ({ health, onRefreshHealth }) => {
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);

  if (!health) {
    return (
      <View style={styles.emptyCard}>
        <Ionicons name="watch-outline" size={36} color="#A1A1AA" />
        <Text style={styles.emptyTitle}>暂未拉取到佳明手表数据</Text>
        <Text style={styles.emptySub}>请下拉刷新或点击右上角设置检查云端连接</Text>
      </View>
    );
  }

  const { sleep, body_battery: bb, heart, activity, body } = health;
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
      Alert.alert(
        '体重已同步至佳明！',
        `已写入 ${num} kg。若想同步给「训记 App」，只要在训记开启「同步苹果健康」，并在苹果健康记录一次即可自动互通。`,
        [
          { text: '好的' },
          {
            text: '打开苹果健康',
            onPress: () => Linking.openURL('x-apple-health://').catch(() => {}),
          },
        ]
      );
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

      {/* 2. Fat-Loss TDEE & Weight Management Card */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="flame" size={18} color="#EA580C" />
          <Text style={styles.cardTitle}>减脂热量缺口与身体指标</Text>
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
            <Text style={styles.statVal}>{body?.total_kcal ?? Math.round(activity.total_kcal || 0)}</Text>
            <Text style={styles.statLbl}>今日总消耗</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: '#059669' }]}>
              {body?.fat_loss_intake_target_kcal ?? '--'}
            </Text>
            <Text style={styles.statLbl}>减脂建议摄入</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{body?.weight_kg ?? '--'}</Text>
            <Text style={styles.statLbl}>体重 (kg)</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{body?.vo2max ?? '--'}</Text>
            <Text style={styles.statLbl}>最大摄氧量</Text>
          </View>
        </View>
        <Text style={styles.footnote}>
          基础代谢 {body?.bmr_kcal ?? '--'} 千卡 + 活动消耗 {body?.active_kcal ?? Math.round(activity.active_kcal || 0)} 千卡
          {body?.bmi ? ` · BMI ${body.bmi}` : ''}
          {body?.fitness_age ? ` · 体能年龄 ${body.fitness_age} 岁` : ''}
        </Text>
      </View>

      {/* 3. Garmin Workouts (Running / Cycling / Strength) */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="barbell" size={18} color="#4F46E5" />
          <Text style={styles.cardTitle}>佳明运动与训练记录</Text>
          <Text style={styles.stepGoalTxt}>最近 {workoutsList.length} 次</Text>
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
            />
          ))
        )}
      </View>

      {/* 4. Body Battery & Stress */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="flash" size={18} color="#D97706" />
          <Text style={styles.cardTitle}>身体电量与全天压力</Text>
        </View>
        <View style={styles.statGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{bb.current ?? '--'}</Text>
            <Text style={styles.statLbl}>当前电量</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: '#10B981' }]}>+{bb.charged ?? 0}</Text>
            <Text style={styles.statLbl}>今日充能</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: '#EF4444' }]}>-{bb.drained ?? 0}</Text>
            <Text style={styles.statLbl}>今日消耗</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{bb.average_stress ?? '--'}</Text>
            <Text style={styles.statLbl}>平均压力</Text>
          </View>
        </View>
        <Text style={styles.footnote}>
          今日电量区间：{bb.lowest ?? '--'} ~ {bb.highest ?? '--'} · 最高压力：{bb.max_stress ?? '--'}
        </Text>
      </View>

      {/* 5. Sleep Stages */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="bed" size={18} color="#6366F1" />
          <Text style={styles.cardTitle}>睡眠结构分析</Text>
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
      </View>

      {/* 6. Heart Rate & Overnight HRV */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="heart" size={18} color="#EF4444" />
          <Text style={styles.cardTitle}>心率与夜间 HRV</Text>
        </View>
        <View style={styles.statGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{heart.resting_hr ?? '--'}</Text>
            <Text style={styles.statLbl}>静息 bpm</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{heart.latest_hr ?? '--'}</Text>
            <Text style={styles.statLbl}>最新 bpm</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{heart.hrv_last_night_avg ?? '--'}</Text>
            <Text style={styles.statLbl}>昨晚 HRV(ms)</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{heart.hrv_status || '--'}</Text>
            <Text style={styles.statLbl}>HRV 状态</Text>
          </View>
        </View>
        <Text style={styles.footnote}>
          今日心率范围：{heart.min_hr ?? '--'} ~ {heart.max_hr ?? '--'} bpm · 7日 HRV 均值：{heart.hrv_weekly_avg ?? '--'} ms
        </Text>
      </View>

      {/* 7. Daily Activity */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="walk" size={18} color="#10B981" />
          <Text style={styles.cardTitle}>日常活动与步数</Text>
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
            距离：{activity.distance_meters ? (activity.distance_meters / 1000).toFixed(2) : '0'} km
          </Text>
          <Text style={styles.legendTxt}>
            高强度：{(activity.vigorous_intensity_minutes || 0) + (activity.moderate_intensity_minutes || 0)} 分钟
          </Text>
        </View>
      </View>

      {/* Weight Logger Modal */}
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
              <Text style={styles.cardTitle}>记录今日体重 (kg)</Text>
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
            <Text style={styles.modalHint}>
              • 保存后将直接写入你的佳明中国区账号，自动更新 BMI 与基础代谢。{'\n'}
              • 联动「训记 App」：在训记「我的 → 身体数据」开启同步苹果健康，体重写入苹果健康后训记会自动同步！
            </Text>
            <SpringPressable
              style={styles.saveWeightBtn}
              onPress={handleSaveWeight}
              disabled={savingWeight}
            >
              {savingWeight ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveWeightBtnTxt}>保存并同步至佳明</Text>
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
    fontSize: 15.5,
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
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 10,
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
    justifyContent: 'space-between',
    gap: 8,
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
  scoreBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  scoreBadgeTxt: {
    fontSize: 12,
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
    fontSize: 19,
    fontWeight: '700',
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
    fontSize: 20,
    fontWeight: '700',
    color: '#18181B',
    textAlign: 'center',
  },
  modalHint: {
    fontSize: 12,
    color: '#71717A',
    lineHeight: 18,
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
