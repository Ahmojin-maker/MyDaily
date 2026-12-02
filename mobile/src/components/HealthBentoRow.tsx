import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import type { GarminDailyData } from "../types";
import { SpringPressable } from "./SpringPressable";

interface Props {
  health: GarminDailyData | null;
  loading: boolean;
  onPressSleep?: () => void;
}

function parseSleepParts(
  durationSeconds: number | null,
): { hours: number; mins: number } | null {
  if (!durationSeconds || durationSeconds <= 0) return null;
  const totalMins = Math.round(durationSeconds / 60);
  return {
    hours: Math.floor(totalMins / 60),
    mins: totalMins % 60,
  };
}

const SparkBarItem: React.FC<{ val: number; idx: number; isLast: boolean }> = ({
  val,
  idx,
  isLast,
}) => {
  const targetH = Math.max(4, Math.min(20, Math.round((val / 100) * 20)));
  const animH = useSharedValue(4);

  useEffect(() => {
    animH.set(
      withDelay(idx * 25, withSpring(targetH, { damping: 16, stiffness: 240 })),
    );
  }, [targetH, idx, animH]);

  const barStyle = useAnimatedStyle(() => ({
    height: animH.value,
  }));

  return (
    <Animated.View
      style={[
        styles.sparkBar,
        barStyle,
        {
          backgroundColor: isLast ? "#EA580C" : "#F59E0B",
          opacity: isLast ? 1 : 0.65,
        },
      ]}
    />
  );
};

export const HealthBentoRow: React.FC<Props> = ({
  health,
  loading,
  onPressSleep,
}) => {
  const bb = health?.body_battery;
  const heart = health?.heart;
  const sleep = health?.sleep;

  const spark =
    bb?.sparkline && bb.sparkline.length > 0
      ? bb.sparkline
      : [35, 68, 76, 62, 48, 36, 25];
  const sleepParts = parseSleepParts(sleep?.duration_seconds ?? null);
  const slicedSpark = spark.slice(0, 8);

  return (
    <View style={styles.row}>
      {/* Card 1: Body Battery & Stress */}
      <SpringPressable style={styles.card} scaleDown={0.955}>
        <View style={styles.cardHeader}>
          <Ionicons name="flash" size={13} color="#D97706" />
          <Text style={styles.cardLabel} numberOfLines={1}>
            身体电量
          </Text>
        </View>
        <Text style={styles.subHint} numberOfLines={1}>
          {bb?.average_stress != null
            ? `平均压力 ${bb.average_stress}`
            : loading
              ? "同步中..."
              : "佳明恢复"}
        </Text>

        <View style={styles.metricLine}>
          <Text style={styles.bigNum}>
            {bb?.current != null ? bb.current : "--"}
          </Text>
          <Text style={styles.unitTxt}>/100</Text>
        </View>

        <View style={styles.sparkRow}>
          {slicedSpark.map((val, idx) => (
            <SparkBarItem
              key={idx}
              val={val}
              idx={idx}
              isLast={idx === slicedSpark.length - 1}
            />
          ))}
        </View>
      </SpringPressable>

      {/* Card 2: Heart Rate & HRV */}
      <SpringPressable style={styles.card} scaleDown={0.955}>
        <View style={styles.cardHeader}>
          <Ionicons name="heart" size={13} color="#EF4444" />
          <Text style={styles.cardLabel} numberOfLines={1}>
            心率
          </Text>
        </View>
        <Text style={styles.subHint} numberOfLines={1}>
          {heart?.resting_hr != null
            ? `静息 ${heart.resting_hr} bpm`
            : "静息 -- bpm"}
        </Text>

        <View style={styles.metricLine}>
          <Text style={styles.bigNum}>{heart?.latest_hr ?? "--"}</Text>
          <Text style={styles.unitTxt}>{health?.date === new Date().toLocaleDateString("sv-SE") ? "最近一次" : "当日最后一次"}{heart?.latest_hr_at ? " · " + new Date(heart.latest_hr_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}) : ""}</Text>
        </View>

        <View style={styles.hrvRow}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor:
                  heart?.hrv_status === "均衡" ? "#10B981" : "#F59E0B",
              },
            ]}
          />
          <Text style={styles.bottomCaption} numberOfLines={1}>
            {heart?.hrv_last_night_avg
              ? `HRV ${heart.hrv_last_night_avg} · ${heart.hrv_status || ""}`
              : "心率平稳"}
          </Text>
        </View>
      </SpringPressable>

      {/* Card 3: Sleep */}
      <SpringPressable
        style={styles.card}
        scaleDown={0.955}
        onPress={onPressSleep}
      >
        <View style={styles.cardHeader}>
          <Ionicons name="bed" size={13} color="#6366F1" />
          <Text style={styles.cardLabel} numberOfLines={1}>
            睡眠
          </Text>
        </View>
        <Text style={styles.subHint} numberOfLines={1}>
          {sleep?.score ? `睡眠 ${sleep.score} 分` : "夜间恢复"}
        </Text>

        {sleepParts ? (
          <View style={styles.metricLine}>
            <Text style={styles.bigNumCompact}>{sleepParts.hours}</Text>
            <Text style={styles.unitTxtCompact}>小时</Text>
            <Text style={styles.bigNumCompact}>{sleepParts.mins}</Text>
            <Text style={styles.unitTxtCompact}>分</Text>
          </View>
        ) : (
          <View style={styles.metricLine}>
            <Text style={styles.unitTxt}>暂未同步</Text>
          </View>
        )}

        <Text style={styles.bottomCaption} numberOfLines={1}>
          {sleep?.sleep_start
            ? `昨晚 ${sleep.sleep_start} 入睡`
            : "打开佳明同步"}
        </Text>
      </SpringPressable>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 9,
    marginBottom: 12,
  },
  card: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingHorizontal: 11,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.035)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
    justifyContent: "space-between",
    minHeight: 118,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  cardLabel: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#27272A",
  },
  subHint: {
    fontSize: 10.5,
    color: "#A1A1AA",
    marginTop: 2,
  },
  metricLine: {
    flexDirection: "row",
    alignItems: "baseline",
    marginVertical: 6,
    flexWrap: "nowrap",
  },
  bigNum: {
    fontSize: 22,
    fontWeight: "700",
    color: "#18181B",
    letterSpacing: -0.5,
  },
  unitTxt: {
    fontSize: 11,
    color: "#71717A",
    marginLeft: 3,
    fontWeight: "500",
  },
  bigNumCompact: {
    fontSize: 19,
    fontWeight: "700",
    color: "#18181B",
    letterSpacing: -0.4,
  },
  unitTxtCompact: {
    fontSize: 10.5,
    color: "#52525B",
    marginHorizontal: 1.5,
    fontWeight: "500",
  },
  sparkRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 3.5,
    height: 20,
  },
  sparkBar: {
    width: 4.5,
    borderRadius: 2,
  },
  hrvRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  statusPill: {
    width: 10,
    height: 5,
    borderRadius: 2.5,
  },
  bottomCaption: {
    fontSize: 10.5,
    color: "#71717A",
    flexShrink: 1,
  },
});
