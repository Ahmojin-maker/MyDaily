import { WorkoutMuscles } from "./WorkoutMuscles";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Svg, {
  Defs,
  Line,
  LinearGradient as SvgGrad,
  Path,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import type { GarminWorkoutDetail } from "../types";
import { fetchWorkoutDetail } from "../services/api";
import {
  fastestKilometerSeconds,
  splitTableRows,
} from "../services/splitTable";
import { RouteMapCard } from "./RouteMapCard";
import Animated, { FadeIn } from "react-native-reanimated";
import { SpringPressable } from "./SpringPressable";

interface Props {
  activityId: string | null;
  onClose: () => void;
}

const ZONE_COLORS: Record<number, string> = {
  1: "#94A3B8",
  2: "#3B82F6",
  3: "#10B981",
  4: "#F59E0B",
  5: "#EF4444",
};

function fmtPaceSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}'${String(r).padStart(2, "0")}"`;
}

const SvgCurveCard: React.FC<{
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  gradId: string;
  data: number[];
  xTicks: string[];
  invertY?: boolean;
  formatY?: (v: number) => string;
}> = ({
  title,
  subtitle,
  icon,
  color,
  gradId,
  data,
  xTicks,
  invertY = false,
  formatY,
}) => {
  if (!data || data.length < 3) return null;

  const W = 320;
  const H = 132;
  const padL = 38;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMin = Math.min(...data);
  const rawMax = Math.max(...data);
  const span = Math.max(rawMax - rawMin, 1);
  const avgVal = data.reduce((a, b) => a + b, 0) / data.length;

  const toY = (val: number) => {
    const norm = (val - rawMin) / span; // 0..1
    const ratio = invertY ? norm : 1 - norm; // if invertY (Pace), smaller sec/km = faster = higher (top)
    return padT + ratio * plotH;
  };

  const toX = (idx: number) => padL + (idx / (data.length - 1)) * plotW;

  const lineCommands = data
    .map(
      (v, i) =>
        `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`,
    )
    .join(" ");

  const areaCommands = `${lineCommands} L${toX(data.length - 1).toFixed(1)},${(
    padT + plotH
  ).toFixed(1)} L${padL.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const avgY = toY(avgVal);
  const fmt = formatY || ((n: number) => String(Math.round(n)));
  const topLabel = invertY ? fmt(rawMin) : fmt(rawMax);
  const midLabel = fmt((rawMin + rawMax) / 2);
  const botLabel = invertY ? fmt(rawMax) : fmt(rawMin);

  return (
    <View style={styles.card}>
      <View style={styles.cardTitleRow}>
        <Ionicons name={icon} size={17} color={color} />
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardSubRight}>{subtitle}</Text>
      </View>

      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        <Defs>
          <SvgGrad id={gradId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <Stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </SvgGrad>
        </Defs>

        {/* Horizontal Grid Lines */}
        {[padT, padT + plotH / 2, padT + plotH].map((gy, idx) => (
          <Line
            key={idx}
            x1={padL}
            y1={gy}
            x2={W - padR}
            y2={gy}
            stroke="#F1F5F9"
            strokeWidth={1}
          />
        ))}

        {/* Dashed Average Line */}
        <Line
          x1={padL}
          y1={avgY}
          x2={W - padR}
          y2={avgY}
          stroke={color}
          strokeWidth={1}
          strokeDasharray="4,4"
          opacity={0.55}
        />

        {/* Y-Axis Labels */}
        <SvgText
          x={padL - 5}
          y={padT + 4}
          fontSize="9.5"
          fill="#94A3B8"
          textAnchor="end"
        >
          {topLabel}
        </SvgText>
        <SvgText
          x={padL - 5}
          y={padT + plotH / 2 + 3}
          fontSize="9.5"
          fill="#94A3B8"
          textAnchor="end"
        >
          {midLabel}
        </SvgText>
        <SvgText
          x={padL - 5}
          y={padT + plotH + 3}
          fontSize="9.5"
          fill="#94A3B8"
          textAnchor="end"
        >
          {botLabel}
        </SvgText>

        {/* Area & Curve Path */}
        <Path d={areaCommands} fill={`url(#${gradId})`} />
        <Path
          d={lineCommands}
          fill="none"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* X-Axis Time Ticks */}
        {xTicks.map((t, idx) => {
          const tx =
            xTicks.length > 1
              ? padL + (idx / (xTicks.length - 1)) * plotW
              : padL + plotW / 2;
          const anchor =
            idx === 0 ? "start" : idx === xTicks.length - 1 ? "end" : "middle";
          return (
            <SvgText
              key={idx}
              x={tx}
              y={H - 5}
              fontSize="9.5"
              fill="#94A3B8"
              textAnchor={anchor}
            >
              {t}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
};

export const WorkoutDetailModal: React.FC<Props> = ({
  activityId,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const [intervalKm, setIntervalKm] = useState(1);
  const [table, setTable] = useState(false);
  const [savedDetail, setDetail] = useState<GarminWorkoutDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!activityId) return;
    let cancelled = false;
    Promise.resolve().then(async () => {
      if (cancelled) return;
      setLoading(true);
      setErr(null);
      setDetail(null);
      setTable(false);
      setIntervalKm(1);
      try {
        const res = await fetchWorkoutDetail(activityId);
        if (!cancelled) setDetail(res);
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : "加载失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activityId]);

  const detail = savedDetail?.id === activityId ? savedDetail : null;
  const ov = detail?.overview;
  const te = detail?.training_effect;
  const rd = detail?.running_dynamics;

  const fastestKm = fastestKilometerSeconds(detail?.splits || []);
  const cycling = /cycl|bik/i.test(detail?.type_key || "");
  const strength = /strength|fitness_equipment/i.test(detail?.type_key || "");
  const speed = (n: number | null | undefined) =>
    n != null && Number.isFinite(n) ? `${n.toFixed(1)} km/h` : "--";
  const exactSplits =
    cycling && detail?.splits_source !== "fit-records"
      ? []
      : detail?.splits || [];
  const fullSpeeds = exactSplits
    .filter(
      (lap) => Math.abs(lap.distance_km - 1) < 0.005 && lap.duration_sec > 0,
    )
    .map((lap) => 3600 / lap.duration_sec);
  const fastestSpeed = fullSpeeds.length ? Math.max(...fullSpeeds) : null;
  const rows = splitTableRows(exactSplits, intervalKm, cycling);
  const bars = splitTableRows(exactSplits, 1, cycling);
  const values = bars.map((row) =>
    cycling
      ? Number(row[2])
      : (() => {
          const parts = String(row[2]).split(":").map(Number);
          return parts.length === 2 ? parts[0] * 60 + parts[1] : NaN;
        })(),
  );
  const valid = values.filter((v,i) => Number.isFinite(v) && v > 0 && Math.abs(exactSplits[i]?.distance_km - 1) < .005);
  const fastest = cycling ? Math.max(...valid) : Math.min(...valid);
  const plotted = values.filter(v=>Number.isFinite(v)&&v>0);
  const scaleFastest = cycling ? Math.max(...plotted) : Math.min(...plotted);
  const slowest = cycling ? Math.min(...plotted) : Math.max(...plotted);

  return (
    <Modal
      visible={!!activityId}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      statusBarTranslucent={Platform.OS !== "ios"}
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.root} edges={["top"]}>
        {/* Top Navigation Header */}
        <View style={styles.topHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {detail?.name || "运动详情分析"}
            </Text>
            {!!detail?.start_time_local && (
              <Text style={styles.headerSub}>
                {detail.start_time_local}
                {ov?.avg_temp_c != null ? ` · 气温 ${ov.avg_temp_c}°C` : ""}
                {ov?.bb_drain != null ? ` · 身体电量 ${ov.bb_drain}` : ""}
              </Text>
            )}
          </View>
          <SpringPressable style={styles.closeBtn} onPress={onClose}>
            <Ionicons name="close" size={20} color="#18181B" />
          </SpringPressable>
        </View>

        {loading && (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#18181B" />
            <Text style={styles.loadingTxt}>
              正在从佳明提取 GPS 轨迹、分段与高阶曲线...
            </Text>
          </View>
        )}

        {err && !loading && (
          <View style={styles.centerBox}>
            <Ionicons name="alert-circle-outline" size={38} color="#EF4444" />
            <Text style={styles.errTxt}>{err}</Text>
          </View>
        )}

        {!loading && detail && ov && (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(insets.bottom, 16) + 28 },
            ]}
            showsVerticalScrollIndicator={false}
          >
            {/* 1. GPS Route Map */}
            {detail.route.has_gps && (
              <RouteMapCard
                coordinates={detail.route.coordinates}
                region={detail.route.region}
              />
            )}

            {/* 2. Hero Core Summary */}
            <View style={styles.card}>
              <View style={styles.heroRow}>
                <View style={styles.heroPrimary}>
                  <Text style={styles.heroBigKm}>
                    {ov.distance_km > 0
                      ? ov.distance_km.toFixed(2)
                      : ov.duration_text}
                  </Text>
                  <Text style={styles.heroBigUnit}>
                    {ov.distance_km > 0 ? "总距离 (公里)" : "训练总时长"}
                  </Text>
                </View>
                <View style={styles.heroRightStats}>
                  {!strength && (
                    <View style={styles.heroMiniItem}>
                      <Text style={styles.heroMiniVal}>
                        {cycling
                          ? speed(ov.moving_speed_kmh ?? ov.avg_speed_kmh)
                          : ov.avg_pace || "--"}
                      </Text>
                      <Text style={styles.heroMiniLbl}>
                        {cycling ? "移动速度" : "平均配速"}
                      </Text>
                    </View>
                  )}
                  <View style={styles.heroMiniItem}>
                    <Text style={styles.heroMiniVal}>{ov.duration_text}</Text>
                    <Text style={styles.heroMiniLbl}>总计用时</Text>
                  </View>
                  <View style={styles.heroMiniItem}>
                    <Text style={[styles.heroMiniVal, { color: "#EA580C" }]}>
                      {ov.calories ?? "--"}
                    </Text>
                    <Text style={styles.heroMiniLbl}>消耗千卡</Text>
                  </View>
                </View>
              </View>

              {!strength ? (
                <View style={styles.runSummaryGrid}>
                  {[
                    {
                      label: cycling ? "最快一公里速度" : "最快一公里配速",
                      value: cycling
                        ? (fastestSpeed?.toFixed(1) ?? "--")
                        : fastestKm === null
                          ? "--"
                          : fmtPaceSec(fastestKm),
                      unit: cycling ? "km/h" : "/km",
                      color: "#0284C7",
                    },
                    {
                      label: "平均心率",
                      value: ov.avg_hr ?? "--",
                      unit: "bpm",
                      color: "#18181B",
                    },
                    {
                      label: "最大心率",
                      value: ov.max_hr ?? "--",
                      unit: "bpm",
                      color: "#18181B",
                    },
                  ].map((metric, index) => (
                    <View
                      key={metric.label}
                      style={[
                        styles.runSummaryMetric,
                        index > 0 && styles.runSummaryDivider,
                      ]}
                    >
                      <Text
                        style={[
                          styles.runSummaryValue,
                          { color: metric.color },
                        ]}
                      >
                        {metric.value}
                      </Text>
                      <Text style={styles.runSummaryUnit}>{metric.unit}</Text>
                      <Text style={styles.runSummaryLabel}>{metric.label}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.subSummaryBar}>
                  <Text style={styles.subSummaryTxt}>
                    {!strength &&
                      (cycling
                        ? `均速 ${speed(ov.avg_speed_kmh)} · 最高速度 ${speed(ov.max_speed_kmh)}`
                        : `均配 ${ov.avg_pace || "--"} · 最佳配速 ${ov.max_pace || "--"}`)}
                    {ov.avg_hr
                      ? `${strength ? "" : " · "}均心 ${ov.avg_hr} (最高 ${ov.max_hr ?? "--"})`
                      : ""}
                    {ov.water_estimated_ml
                      ? ` · 出汗约 ${ov.water_estimated_ml}ml`
                      : ""}
                  </Text>
                </View>
              )}
            </View>

            {/* 3. Training Effect (Aerobic & Anaerobic) */}
            {te && (te.aerobic != null || te.anaerobic != null) && (
              <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                  <Ionicons name="flash" size={17} color="#10B981" />
                  <Text style={styles.cardTitle}>佳明训练效果评估</Text>
                  <View style={styles.teBadge}>
                    <Text style={styles.teBadgeTxt}>
                      {te.label_cn}
                      {te.training_load ? ` · 负荷 ${te.training_load}` : ""}
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 10 }}>
                  <View style={{ gap: 4 }}>
                    <View style={styles.teLine}>
                      <Text style={styles.teLabel}>有氧训练效果</Text>
                      <Text style={[styles.teVal, { color: "#059669" }]}>
                        {te.aerobic?.toFixed(1) ?? "0.0"} · {te.aerobic_desc}
                      </Text>
                    </View>
                    <View style={styles.teTrack}>
                      <View
                        style={[
                          styles.teFill,
                          {
                            width: `${Math.min(100, ((te.aerobic || 0) / 5) * 100)}%`,
                            backgroundColor: "#10B981",
                          },
                        ]}
                      />
                    </View>
                  </View>

                  <View style={{ gap: 4 }}>
                    <View style={styles.teLine}>
                      <Text style={styles.teLabel}>无氧训练效果</Text>
                      <Text style={[styles.teVal, { color: "#6366F1" }]}>
                        {te.anaerobic?.toFixed(1) ?? "0.0"} ·{" "}
                        {te.anaerobic_desc}
                      </Text>
                    </View>
                    <View style={styles.teTrack}>
                      <View
                        style={[
                          styles.teFill,
                          {
                            width: `${Math.min(100, ((te.anaerobic || 0) / 5) * 100)}%`,
                            backgroundColor: "#6366F1",
                          },
                        ]}
                      />
                    </View>
                  </View>
                </View>
              </View>
            )}

            {/* 4. Running Dynamics (Stride, GCT, Vertical Oscillation, Cadence, Power, Elevation) */}
            {!strength &&
              !cycling &&
              rd &&
              (rd.stride_length_cm != null ||
                rd.ground_contact_time_ms != null ||
                rd.avg_cadence_spm != null) && (
                <View style={styles.card}>
                  <View style={styles.cardTitleRow}>
                    <Ionicons name="analytics" size={17} color="#4F46E5" />
                    <Text style={styles.cardTitle}>高阶跑步动态指标</Text>
                  </View>
                  <View style={styles.dynamicsGrid}>
                    <View style={styles.dynBox}>
                      <Text style={styles.dynVal}>
                        {rd.stride_length_cm != null
                          ? `${rd.stride_length_cm} cm`
                          : "--"}
                      </Text>
                      <Text style={styles.dynLbl}>平均步幅</Text>
                    </View>
                    <View style={styles.dynBox}>
                      <Text style={styles.dynVal}>
                        {rd.ground_contact_time_ms != null
                          ? `${rd.ground_contact_time_ms} ms`
                          : "--"}
                      </Text>
                      <Text style={styles.dynLbl}>触地时间</Text>
                    </View>
                    <View style={styles.dynBox}>
                      <Text style={styles.dynVal}>
                        {rd.vertical_oscillation_cm != null
                          ? `${rd.vertical_oscillation_cm} cm`
                          : "--"}
                      </Text>
                      <Text style={styles.dynLbl}>
                        垂直振幅
                        {rd.vertical_ratio_pct
                          ? ` (${rd.vertical_ratio_pct}%)`
                          : ""}
                      </Text>
                    </View>
                    <View style={styles.dynBox}>
                      <Text style={styles.dynVal}>
                        {rd.avg_cadence_spm != null
                          ? `${rd.avg_cadence_spm}`
                          : "--"}
                      </Text>
                      <Text style={styles.dynLbl}>
                        移动步频
                        {rd.max_cadence_spm ? ` (峰${rd.max_cadence_spm})` : ""}
                      </Text>
                    </View>
                    <View style={styles.dynBox}>
                      <Text style={styles.dynVal}>
                        {rd.avg_power_w != null ? `${rd.avg_power_w} W` : "--"}
                      </Text>
                      <Text style={styles.dynLbl}>
                        平均功率{rd.max_power_w ? ` (峰${rd.max_power_w})` : ""}
                      </Text>
                    </View>
                    <View style={styles.dynBox}>
                      <Text style={styles.dynVal}>
                        +{ov.elevation_gain ?? 0} / -{ov.elevation_loss ?? 0}m
                      </Text>
                      <Text style={styles.dynLbl}>累计爬升/下降</Text>
                    </View>
                  </View>
                </View>
              )}

            {/* 5. Per-Kilometer Splits Table */}
            {cycling && rd?.cycling_cadence != null && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>踏频</Text>
                <Text>{rd.cycling_cadence} rpm</Text>
              </View>
            )}
            {cycling && (
              <Text
                style={{
                  color: "#64748B",
                  fontSize: 11,
                  marginHorizontal: 16,
                  marginBottom: 10,
                }}
              >
                {detail.split_warning ||
                  (detail.splits_source !== "fit-records"
                    ? "每公里速度需要更新后端后重新读取原始 FIT 记录"
                    : detail.split_time_basis === "timer"
                      ? "原始 FIT 每公里分段 · 扣除计时暂停；采样不足的分段显示 --"
                      : "原始 FIT 每公里分段 · 无暂停标记，使用经过时间；采样不足显示 --")}
              </Text>
            )}
            {!strength && exactSplits.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                  <Ionicons name="timer-outline" size={17} color="#0284C7" />
                  <Text style={styles.cardTitle}>公里分段</Text>
                  <SpringPressable
                    accessibilityRole="button"
                    onPress={() => setTable(!table)}
                  >
                    <Text style={styles.cardSubRight}>
                      {table ? "柱状图 ▤" : "数据表 ▦"}
                    </Text>
                  </SpringPressable>
                </View>

                {table && (
                  <View
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 5,
                      marginVertical: 8,
                    }}
                  >
                    {[1, 2, 3, 5, 10, 20].map((km) => (
                      <SpringPressable
                        key={km}
                        accessibilityRole="button"
                        accessibilityState={{ selected: km === intervalKm }}
                        onPress={() => setIntervalKm(km)}
                        style={{
                          paddingHorizontal: 9,
                          paddingVertical: 8,
                          borderRadius: 8,
                          backgroundColor:
                            km === intervalKm ? "#0369A1" : "#F1F5F9",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            color: km === intervalKm ? "#fff" : "#334155",
                          }}
                        >
                          {km} km
                        </Text>
                      </SpringPressable>
                    ))}
                  </View>
                )}
                <Animated.View
                  key={table ? `table-${intervalKm}` : "bars"}
                  entering={FadeIn.duration(180)}
                >
                  {table
                    ? [
                        cycling
                          ? ["序号", "距离/km", "速度 km/h", "心率", "踏频 rpm"]
                          : [
                              "序号",
                              "距离/km",
                              "配速",
                              "心率",
                              "步频",
                              "触地/ms",
                            ],
                        ...rows,
                      ].map((cells, i) => (
                        <View
                          key={i}
                          style={{
                            flexDirection: "row",
                            paddingVertical: 7,
                            backgroundColor: i % 2 ? "#fff" : "#F3F6F7",
                          }}
                        >
                          {cells.map((v, col) => (
                            <Text
                              key={col}
                              adjustsFontSizeToFit
                              numberOfLines={1}
                              style={{
                                flex: 1,
                                textAlign: "center",
                                fontSize: 12,
                              }}
                            >
                              {v ?? "—"}
                            </Text>
                          ))}
                        </View>
                      ))
                    : bars.map((row, idx) => {
                        const value = values[idx];
                        const isFastest =
                          Number.isFinite(value) &&
                          value > 0 &&
                          value === fastest && Math.abs(exactSplits[idx]?.distance_km - 1) < .005;
                        const barPct =
                          !Number.isFinite(value) || value <= 0
                            ? 0
                            : scaleFastest === slowest
                              ? 100
                              : Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    28 +
                                      (72 *
                                        (cycling
                                          ? value - slowest
                                          : slowest - value)) /
                                        Math.abs(scaleFastest - slowest),
                                  ),
                                );

                        return (
                          <View
                            key={idx}
                            style={[
                              styles.splitRow,
                              idx > 0 && styles.splitBorder,
                            ]}
                          >
                            <View style={styles.splitTopLine}>
                              <Text style={styles.splitKmTxt}>
                                {Number(row[1]) >= 0.98
                                  ? `第 ${idx + 1} 公里`
                                  : `尾段 ${row[1]} km`}
                              </Text>
                              <View style={styles.splitBarWrap}>
                                <View
                                  style={[
                                    styles.splitBarFill,
                                    {
                                      width: `${barPct}%`,
                                      backgroundColor: isFastest
                                        ? "#10B981"
                                        : "#3B82F6",
                                    },
                                  ]}
                                />
                              </View>
                              <Text
                                style={[
                                  styles.splitPaceTxt,
                                  isFastest && { color: "#059669" },
                                ]}
                              >
                                {isFastest ? "⚡ " : ""}
                                {row[2]}
                                {cycling ? " km/h" : ""}
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                </Animated.View>
              </View>
            )}

            {/* 6. Time-Series Curves: Pace, Heart Rate, Elevation */}
            {!strength && (
              <SvgCurveCard
                title={cycling ? "速度曲线 (km/h)" : "配速曲线 (越快越高)"}
                subtitle={
                  cycling
                    ? `移动均速 ${speed(ov.moving_speed_kmh ?? ov.avg_speed_kmh)}`
                    : `移动均配 ${ov.moving_pace || ov.avg_pace || "--"} · 最佳 ${ov.max_pace || "--"}`
                }
                icon="speedometer-outline"
                color="#2563EB"
                gradId="paceGrad"
                data={
                  cycling
                    ? detail.charts.speed_kmh || []
                    : detail.charts.pace_sec
                }
                xTicks={detail.charts.x_ticks}
                invertY={!cycling}
                formatY={cycling ? (v) => v.toFixed(1) : fmtPaceSec}
              />
            )}

            <SvgCurveCard
              title="心率变化曲线"
              subtitle={`最低 ${ov.min_hr ?? "--"} · 平均 ${ov.avg_hr ?? "--"} · 峰值 ${ov.max_hr ?? "--"} bpm`}
              icon="heart"
              color="#EF4444"
              gradId="hrGrad"
              data={detail.charts.heart_rate}
              xTicks={detail.charts.x_ticks}
              formatY={(v) => `${Math.round(v)}`}
            />

            <SvgCurveCard
              title="海拔高度曲线"
              subtitle={`最低 ${ov.min_elevation ?? "--"}m · 最高 ${ov.max_elevation ?? "--"}m · 爬升 +${ov.elevation_gain ?? 0}m`}
              icon="trending-up"
              color="#059669"
              gradId="elevGrad"
              data={detail.charts.elevation_m}
              xTicks={detail.charts.x_ticks}
              formatY={(v) => `${v.toFixed(0)}m`}
            />

            {/* 7. Heart Rate Zones Breakdown */}
            {detail.hr_zones && detail.hr_zones.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                  <Ionicons name="pulse" size={17} color="#EF4444" />
                  <Text style={styles.cardTitle}>心率所在区间时长占比</Text>
                </View>
                <View style={styles.zoneStackedBar}>
                  {detail.hr_zones.map((z) =>
                    z.percent > 0 ? (
                      <View
                        key={z.zone}
                        style={{
                          flex: Math.max(z.percent, 2),
                          backgroundColor: ZONE_COLORS[z.zone] || "#94A3B8",
                        }}
                      />
                    ) : null,
                  )}
                </View>
                <View style={{ gap: 6, marginTop: 10 }}>
                  {detail.hr_zones.map((z) => (
                    <View key={z.zone} style={styles.zoneRow}>
                      <View
                        style={[
                          styles.zoneColorDot,
                          { backgroundColor: ZONE_COLORS[z.zone] || "#94A3B8" },
                        ]}
                      />
                      <Text style={styles.zoneNameTxt}>
                        {z.label}
                        {z.low_bpm ? ` (${z.low_bpm}+ bpm)` : ""}
                      </Text>
                      <Text style={styles.zoneDurTxt}>{z.duration_text}</Text>
                      <Text style={styles.zonePctTxt}>{z.percent}%</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* 8. Strength Exercise Sets (if gym workout) */}
            {strength && <WorkoutMuscles summary={detail.strength_summary} />}

            {detail.strength_sets && detail.strength_sets.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                  <Ionicons name="barbell" size={17} color="#4F46E5" />
                  <Text style={styles.cardTitle}>力量训练动作组数明细</Text>
                </View>
                {detail.strength_sets.map((s) => (
                  <View key={s.set_no} style={styles.setRow}>
                    <Text style={styles.setNo}>第 {s.set_no} 组</Text>
                    <Text style={styles.setEx}>{s.exercise}</Text>
                    <Text style={styles.setWt}>
                      {s.weight_kg != null ? `${s.weight_kg} kg` : "自重"} ×{" "}
                      {s.reps ?? "--"} 次
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#F5F4F0",
  },
  topHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E4E4E7",
    gap: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#18181B",
  },
  headerSub: {
    fontSize: 12,
    color: "#71717A",
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    gap: 12,
  },
  loadingTxt: {
    fontSize: 13.5,
    color: "#71717A",
  },
  errTxt: {
    fontSize: 14,
    color: "#DC2626",
    textAlign: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 15,
    paddingBottom: 42,
    gap: 12,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.04)",
    gap: 8,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#18181B",
    flex: 1,
  },
  cardSubRight: {
    fontSize: 11.5,
    color: "#71717A",
    fontWeight: "500",
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  heroPrimary: {
    justifyContent: "center",
  },
  heroBigKm: {
    fontSize: 34,
    fontWeight: "800",
    color: "#18181B",
    letterSpacing: -1,
  },
  heroBigUnit: {
    fontSize: 11.5,
    color: "#71717A",
    marginTop: 2,
  },
  heroRightStats: {
    flexDirection: "row",
    gap: 14,
  },
  heroMiniItem: {
    alignItems: "center",
  },
  heroMiniVal: {
    fontSize: 16.5,
    fontWeight: "700",
    color: "#18181B",
  },
  heroMiniLbl: {
    fontSize: 11,
    color: "#71717A",
    marginTop: 3,
  },
  runSummaryGrid: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#EDF0F3",
    marginTop: 16,
    paddingTop: 16,
  },
  runSummaryMetric: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 3,
  },
  runSummaryDivider: { borderLeftWidth: 1, borderLeftColor: "#EDF0F3" },
  runSummaryValue: {
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  runSummaryUnit: { fontSize: 10, color: "#94A3B8" },
  runSummaryLabel: { fontSize: 10, color: "#64748B", textAlign: "center" },
  subSummaryBar: {
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 4,
  },
  subSummaryTxt: {
    fontSize: 11.5,
    color: "#475569",
  },
  teBadge: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  teBadgeTxt: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#059669",
  },
  teLine: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  teLabel: {
    fontSize: 12.5,
    color: "#52525B",
    fontWeight: "600",
  },
  teVal: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  teTrack: {
    height: 8,
    backgroundColor: "#F4F4F5",
    borderRadius: 4,
    overflow: "hidden",
  },
  teFill: {
    height: "100%",
    borderRadius: 4,
  },
  dynamicsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 12,
  },
  dynBox: {
    width: "33.33%",
    alignItems: "center",
  },
  dynVal: {
    fontSize: 16,
    fontWeight: "700",
    color: "#18181B",
  },
  dynLbl: {
    fontSize: 11,
    color: "#71717A",
    marginTop: 2,
    textAlign: "center",
  },
  splitRow: {
    paddingVertical: 8,
    gap: 4,
  },
  splitBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#F4F4F5",
  },
  splitTopLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  splitKmTxt: {
    width: 72,
    fontSize: 12.5,
    fontWeight: "700",
    color: "#27272A",
  },
  splitBarWrap: {
    flex: 1,
    minWidth: 0,
    height: 8,
    backgroundColor: "#F1F5F9",
    borderRadius: 4,
    overflow: "hidden",
  },
  splitBarFill: {
    height: "100%",
    borderRadius: 4,
  },
  splitPaceTxt: {
    width: 86,
    textAlign: "right",
    fontSize: 13,
    fontWeight: "800",
    color: "#18181B",
  },
  splitMetaTxt: {
    fontSize: 11,
    color: "#64748B",
    marginLeft: 80,
  },
  zoneStackedBar: {
    flexDirection: "row",
    height: 10,
    borderRadius: 5,
    overflow: "hidden",
    gap: 2,
  },
  zoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  zoneColorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  zoneNameTxt: {
    fontSize: 12.5,
    color: "#334155",
    flex: 1,
  },
  zoneDurTxt: {
    fontSize: 12,
    color: "#64748B",
  },
  zonePctTxt: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#18181B",
    width: 44,
    textAlign: "right",
  },
  setRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#F4F4F5",
  },
  setNo: {
    width: 54,
    fontSize: 12,
    color: "#94A3B8",
  },
  setEx: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
    color: "#18181B",
  },
  setWt: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#4F46E5",
  },
});
