import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import type { GarminOvernightMetric, GarminOvernightStatus } from '../types';
import { SpringPressable } from './SpringPressable';

interface Props {
  overnight?: GarminOvernightStatus | null;
  compact?: boolean;
  defaultExpanded?: boolean;
}

function computeDotPercent(m: GarminOvernightMetric): number {
  if (m.value == null || m.baseline_low == null || m.baseline_high == null) {
    return 50;
  }
  const span = Math.max(m.baseline_high - m.baseline_low, 0.1);
  if (m.status === 'BELOW' || m.value < m.baseline_low) {
    const ratio = Math.min((m.baseline_low - m.value) / span, 1);
    return Math.max(5, Math.round(18 - ratio * 13));
  }
  if (m.status === 'ABOVE' || m.value > m.baseline_high) {
    const ratio = Math.min((m.value - m.baseline_high) / span, 1);
    return Math.min(95, Math.round(82 + ratio * 13));
  }
  const ratio = Math.max(0, Math.min(1, (m.value - m.baseline_low) / span));
  return Math.round(22 + ratio * 56);
}

const MetricBarRow: React.FC<{ m: GarminOvernightMetric }> = ({ m }) => {
  const isUnknown = m.status === 'UNKNOWN' || m.value == null;
  const targetPct = computeDotPercent(m);
  const dotColor = isUnknown ? '#D4D4D8' : m.is_outlier ? '#F59E0B' : '#10B981';

  const animPct = useSharedValue(50);
  useEffect(() => {
    animPct.value = withSpring(targetPct, { damping: 18, stiffness: 220 });
  }, [targetPct, animPct]);

  const dotAnimStyle = useAnimatedStyle(() => ({
    left: `${animPct.value}%`,
  }));

  return (
    <Animated.View
      entering={FadeInDown.springify().damping(22).stiffness(260)}
      layout={LinearTransition.springify().damping(22).stiffness(260)}
      style={styles.metricRow}
    >
      <View style={styles.metricLabelCol}>
        <Text style={styles.metricName}>{m.label}</Text>
        <Text style={styles.baselineRangeTxt}>基线 {m.baseline_text}</Text>
      </View>

      <View style={styles.barCol}>
        <View style={styles.trackBg}>
          <View
            style={[
              styles.baselineBand,
              {
                backgroundColor: m.is_outlier
                  ? 'rgba(245, 158, 11, 0.18)'
                  : 'rgba(16, 185, 129, 0.20)',
              },
            ]}
          />
          {!isUnknown && (
            <Animated.View
              style={[
                styles.valueDot,
                { backgroundColor: dotColor },
                dotAnimStyle,
              ]}
            />
          )}
        </View>
      </View>

      <View style={styles.metricValCol}>
        <Text
          style={[
            styles.metricValTxt,
            m.is_outlier && { color: '#D97706' },
            isUnknown && { color: '#A1A1AA', fontWeight: '500', fontSize: 12 },
          ]}
        >
          {m.value_text}
        </Text>
        <Text
          style={[
            styles.statusTagTxt,
            {
              color: isUnknown
                ? '#A1A1AA'
                : m.is_outlier
                  ? '#D97706'
                  : '#059669',
            },
          ]}
        >
          {m.status_text}
        </Text>
      </View>
    </Animated.View>
  );
};

export const OvernightStatusCard: React.FC<Props> = ({
  overnight,
  compact = true,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded || !compact);
  const chevronRot = useSharedValue(defaultExpanded || !compact ? 180 : 0);

  useEffect(() => {
    chevronRot.value = withSpring(expanded ? 180 : 0, {
      damping: 20,
      stiffness: 280,
    });
  }, [expanded, chevronRot]);

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevronRot.value}deg` }],
  }));

  if (!overnight || !overnight.metrics || overnight.metrics.length === 0) {
    return null;
  }

  const activeMetrics = compact
    ? overnight.metrics.filter((m) => m.status !== 'UNKNOWN')
    : overnight.metrics;

  if (activeMetrics.length === 0) return null;

  const hasOutlier = overnight.outliers_count > 0;
  const sortedMetrics = activeMetrics
    .filter((m) => m.is_outlier)
    .concat(activeMetrics.filter((m) => !m.is_outlier));

  const visibleMetrics = expanded
    ? sortedMetrics
    : sortedMetrics.slice(0, hasOutlier ? 2 : 3);

  return (
    <Animated.View
      layout={LinearTransition.springify().damping(22).stiffness(260)}
      style={styles.card}
    >
      <SpringPressable
        style={styles.headerRow}
        scaleDown={0.985}
        onPress={() => {
          if (compact) {
            Haptics.selectionAsync().catch(() => {});
            setExpanded((v) => !v);
          }
        }}
      >
        <View style={styles.titleLeft}>
          <View
            style={[
              styles.statusIconWrap,
              { backgroundColor: hasOutlier ? '#FEF3C7' : '#ECFDF5' },
            ]}
          >
            <Ionicons
              name={hasOutlier ? 'alert-circle' : 'checkmark-circle'}
              size={16}
              color={hasOutlier ? '#D97706' : '#059669'}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>
              {hasOutlier
                ? `昨晚睡眠指标 · ${overnight.outliers_count} 项偏离基线`
                : '昨晚睡眠指标 · 全部在正常范围内'}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {overnight.in_range_count}/{overnight.monitored_count} 项达标
              {overnight.sleep_bb_change != null
                ? ` · 充能 +${overnight.sleep_bb_change}`
                : ''}
              {overnight.tonight_sleep_need_text
                ? ` · 今晚建议睡 ${overnight.tonight_sleep_need_text}`
                : ''}
            </Text>
          </View>
        </View>

        <View style={styles.rightWrap}>
          {overnight.readiness_score != null && (
            <View style={styles.readinessPill}>
              <Text style={styles.readinessTxt}>
                准备度 {overnight.readiness_score}
              </Text>
            </View>
          )}
          {compact && (
            <Animated.View style={chevronStyle}>
              <Ionicons name="chevron-down" size={16} color="#A1A1AA" />
            </Animated.View>
          )}
        </View>
      </SpringPressable>

      <Animated.View
        layout={LinearTransition.springify().damping(22).stiffness(260)}
        style={styles.metricsWrap}
      >
        {visibleMetrics.map((m) => (
          <MetricBarRow key={m.type} m={m} />
        ))}
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.035)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  statusIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#18181B',
  },
  subtitle: {
    fontSize: 11.5,
    color: '#71717A',
    marginTop: 2,
  },
  rightWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  readinessPill: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 9,
  },
  readinessTxt: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4F46E5',
  },
  metricsWrap: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F4F4F5',
    gap: 10,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  metricLabelCol: {
    width: 88,
  },
  metricName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#27272A',
  },
  baselineRangeTxt: {
    fontSize: 10.5,
    color: '#A1A1AA',
    marginTop: 1,
  },
  barCol: {
    flex: 1,
    justifyContent: 'center',
  },
  trackBg: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F4F4F5',
    justifyContent: 'center',
    position: 'relative',
  },
  baselineBand: {
    position: 'absolute',
    left: '20%',
    width: '60%',
    top: 0,
    bottom: 0,
    borderRadius: 3,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  valueDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    marginLeft: -5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  metricValCol: {
    width: 68,
    alignItems: 'flex-end',
  },
  metricValTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#18181B',
  },
  statusTagTxt: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 1,
  },
});
