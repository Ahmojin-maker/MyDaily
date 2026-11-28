import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { GarminDailyData } from '../types';
import { OvernightStatusCard } from './OvernightStatusCard';

interface Props {
  health: GarminDailyData | null;
}

function fmtMins(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '0分';
  const mins = Math.round(seconds / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}小时${m}分` : `${m}分`;
}

export const HealthDetailView: React.FC<Props> = ({ health }) => {
  if (!health) {
    return (
      <View style={styles.emptyCard}>
        <Ionicons name="watch-outline" size={36} color="#A1A1AA" />
        <Text style={styles.emptyTitle}>暂未拉取到佳明手表数据</Text>
        <Text style={styles.emptySub}>请确认电脑端后端服务已开启，或点击右上角设置检查电脑地址</Text>
      </View>
    );
  }

  const { sleep, body_battery: bb, heart, activity } = health;
  const totalStageSec =
    (sleep.deep_seconds || 0) +
    (sleep.light_seconds || 0) +
    (sleep.rem_seconds || 0) +
    (sleep.awake_seconds || 0);

  const stepPct =
    activity.steps && activity.step_goal
      ? Math.min(100, Math.round((activity.steps / activity.step_goal) * 100))
      : 0;

  return (
    <View style={styles.container}>
      {/* Garmin Overnight Vitals Baseline Range */}
      <OvernightStatusCard overnight={health.overnight_status} compact={false} />

      {/* Body Battery & Stress */}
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

      {/* Sleep Stages */}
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

      {/* Heart Rate & Overnight HRV */}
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

      {/* Daily Activity */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="walk" size={18} color="#10B981" />
          <Text style={styles.cardTitle}>日常活动与消耗</Text>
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
          <Text style={styles.legendTxt}>活动：{Math.round(activity.active_kcal || 0)} 千卡</Text>
        </View>
      </View>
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
    fontSize: 20,
    fontWeight: '700',
    color: '#18181B',
  },
  statLbl: {
    fontSize: 11.5,
    color: '#71717A',
    marginTop: 3,
  },
  footnote: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 4,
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
});
