import { StrengthDisplaySection } from "./StrengthDisplaySection";
import Animated, { FadeIn } from "react-native-reanimated";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MuscleBody, muscleLabels } from "./MuscleBody";
import type { GarminStrengthHubData, StrengthWorkout } from "../types";
const groups = [
  "胸部",
  "背部",
  "臀腿",
  "肩部",
  "手臂",
  "核心",
  "小腿",
  "未分类",
];
const fmt = (n: number) => Math.round(n).toLocaleString();
function tint(value: number, peak: number) {
  if (!value) return "#EEF1F3";
  const ratio = value / Math.max(peak, value);
  return `rgb(${Math.round(195 - 180 * ratio)},${Math.round(230 - 110 * ratio)},${Math.round(250 - 25 * ratio)})`;
}
export function StrengthOverview({
  data,
  month,
  onSelectMonth,
  onSelectDay,
}: {
  data: GarminStrengthHubData;
  month: string;
  onSelectMonth: (month: string) => void;
  onSelectDay?: (day:string)=>void;
}) {
  const [width, setWidth] = useState(0);
  const selected = data.months.find((m) => m.month === month);
  const [year, num] = month.split("-").map(Number);
  const days = new Date(year, num, 0).getDate();
  const offset = (new Date(year, num - 1, 1).getDay() + 6) % 7;
  const workouts = selected?.workouts || [];
  const daily: Record<
    number,
    { volume: number; count: number; missing: number }
  > = {};
  for (const w of workouts) {
    const d = Number(w.date.slice(8));
    const value = daily[d] || { volume: 0, count: 0, missing: 0 };
    value.volume += w.volume_kg || 0;
    value.count++;
    if (w.volume_kg == null) value.missing++;
    daily[d] = value;
  }
  const peak = Math.max(1, ...Object.values(daily).map((v) => v.volume));
  const week = data.week_days || [];
  const maxMinutes = Math.max(1, ...week.map((d) => d.minutes));
  const size = Math.max(0, Math.floor((width - 18) / 7));
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={[s.card, { flex: 1, padding: 12 }]}>
        <Text style={{ fontSize: 14, fontWeight: "700" }}>本周锻炼时长</Text>
        <Text style={{ fontSize: 11, color: "#71717A" }}>
          本周健身 {data.week_count} 次 · {data.week_duration}
        </Text>
        <View
          style={{
            flexDirection: "row",
            height: 100,
            gap: 3,
            alignItems: "flex-end",
          }}
        >
          {week.map((d, i) => (
            <View
              key={d.date}
              style={{ flex: 1, alignItems: "center", gap: 4 }}
            >
              <Text style={{ fontSize: 9, color: "#71717A" }}>
                {Math.round(d.minutes)}
              </Text>
              <View
                style={{
                  height: Math.max(2, (d.minutes / maxMinutes) * 58),
                  width: "75%",
                  backgroundColor: "#38BDF8",
                  borderRadius: 3,
                }}
              />
              <Text style={{ fontSize: 9, color: "#71717A" }}>
                {"一二三四五六日"[i]}
              </Text>
            </View>
          ))}
        </View>
      </View>
      <View style={[s.card, { flex: 1, padding: 12 }]}>
        <Pressable
          onPress={() => onSelectMonth(month)}
          accessibilityRole="button"
        >
          <Text style={{ fontSize: 14, fontWeight: "700" }}>
            {num}月回顾 · {selected?.count ?? 0}次
          </Text>
        </Pressable>
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{ flexDirection: "row", flexWrap: "wrap", gap: 3 }}
        >
          {size > 0 &&
            Array.from({ length: offset + days }, (_, i) => {
              const day = i - offset + 1;
              const d = daily[day];
              return (
                <Pressable
                  disabled={day < 1}
                  onPress={() => onSelectDay?.(`${month}-${String(day).padStart(2,"0")}`)}
                  key={i}
                  accessibilityLabel={
                    day < 1
                      ? ""
                      : `${month}-${day}，${d?.missing ? "容量未知" : `训练容量${d?.volume || 0}公斤次`}`
                  }
                  style={{
                    width: size,
                    height: size,
                    borderRadius: 5,
                    backgroundColor:
                      day < 1 ? "transparent" : tint(d?.volume || 0, peak),
                    justifyContent: "center",
                    alignItems: "center",
                    borderWidth: d?.count ? 1 : 0,
                    borderColor: "#7DB9DD",
                  }}
                >
                  <Text style={{ fontSize: 8, color: "#234355" }}>
                    {day > 0 ? day : ""}
                  </Text>
                  {!!d?.missing && <Text style={{ fontSize: 9 }}>?</Text>}
                </Pressable>
              );
            })}
        </View>
      </View>
    </View>
  );
}

export function MuscleDistribution({ data }: { data: GarminStrengthHubData }) {
  const [showHelp,setShowHelp]=useState(false);
  const [period, setPeriod] = useState<"week" | "month" | "year">("month");
  const [offset, setOffset] = useState(0);
  const today = new Date();
  let start: Date, end: Date;
  if (period === "week") {
    start = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - ((today.getDay() + 6) % 7) + offset * 7,
    );
    end = new Date(start);
    end.setDate(end.getDate() + 7);
  } else if (period === "month") {
    start = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  } else {
    start = new Date(today.getFullYear() + offset, 0, 1);
    end = new Date(today.getFullYear() + offset + 1, 0, 1);
  }
  const iso = (d: Date) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  const last = new Date(end);
  last.setDate(last.getDate() - 1);
  const workouts: StrengthWorkout[] = data.months
    .flatMap((m) => m.workouts)
    .filter((w) => w.date >= iso(start) && w.date < iso(end));
  const counts: Record<string, number> = {};
  const regions: Record<string, number> = {};
  for (const w of workouts)
    for (const [name, n] of Object.entries(w.muscle_regions || {}))
      regions[name] = (regions[name] || 0) + n;
  for (const w of workouts)
    for (const [g, n] of Object.entries(w.muscle_sets || {}))
      counts[g] = (counts[g] || 0) + n;
  const volumes: Record<string, number> = {};
  const regionVolumes: Record<string, number> = {};
  for (const w of workouts) {
    for (const [key, value] of Object.entries(w.muscle_volumes || {}))
      volumes[key] = (volumes[key] || 0) + value;
    for (const [key, value] of Object.entries(w.region_volumes || {}))
      regionVolumes[key] = (regionVolumes[key] || 0) + value;
  }
  const hasVolumes = workouts.some(
    (w) => w.sets_available !== false && w.muscle_volumes != null,
  );
  const incompleteVolumes = workouts.some(
    (w) => w.sets_available === false || w.muscle_volumes == null,
  );
  const volumeText = (value: number) =>
    hasVolumes
      ? `${fmt(value)}${incompleteVolumes ? "+" : ""} kg·次`
      : "容量待同步";
  const peak = Math.max(1, ...Object.values(counts));
  return (
    <View style={s.card}>
      <Text style={s.title}>肌群训练分布</Text>
      <View style={s.row}>
        {(["week", "month", "year"] as const).map((p) => (
          <Pressable
            key={p}
            onPress={() => {
              setPeriod(p);
              setOffset(0);
            }}
            style={[
              s.pill,
              { backgroundColor: period === p ? "#D6EDFF" : "#F4F4F5" },
            ]}
          >
            <Text>{p === "week" ? "周" : p === "month" ? "月" : "年"}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.row}>
        <Pressable onPress={() => setOffset((n) => n - 1)}>
          <Text>‹ 上一期</Text>
        </Pressable>
        <Text style={[s.hint, { flex: 1, textAlign: "center" }]}>
          {iso(start)} — {iso(last)}
        </Text>
        <Pressable
          disabled={offset >= 0}
          onPress={() => setOffset((n) => n + 1)}
        >
          <Text style={{ opacity: offset >= 0 ? 0.3 : 1 }}>下一期 ›</Text>
        </Pressable>
      </View>
      <Animated.View
        key={`${period}-${offset}`}
        entering={FadeIn.duration(180)}
        style={{ gap: 12 }}
      >
        <Text style={s.hint}>
          {workouts.length} 次训练 ·{" "}
          {Math.round(
            workouts.reduce((n, w) => n + (w.duration_seconds || 0), 0) / 60,
          )}{" "}
          分钟 · {fmt(workouts.reduce((n, w) => n + (w.calories || 0), 0))} kcal
          · 容量 {fmt(workouts.reduce((n, w) => n + (w.volume_kg || 0), 0))}{" "}
          kg·次
        </Text>
        <MuscleBody values={regions} />
        <Pressable onPress={()=>setShowHelp(!showHelp)}><Text style={s.hint}>ⓘ 容量与肌群统计说明</Text></Pressable>
        {showHelp && <Text style={s.hint}>
          按佳明 ACTIVE
          有效组统计，肌群按动作类别映射，可能包含热身组；未知动作计入未分类。人体图按动作名称优先匹配主要参与肌群，一组可能涉及多个肌群；显示范围取决于佳明记录的动作明细。
        </Text>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {groups.map((g) => (
            <View
              key={g}
              style={{
                width: "30%",
                backgroundColor: "#F4F7FA",
                borderRadius: 12,
                padding: 10,
                gap: 6,
              }}
            >
              <Text>{g}</Text>
              <Text style={s.hint}>{counts[g] || 0} 组</Text>
              <Text style={s.hint}>{volumeText(volumes[g] || 0)}</Text>
              <View
                style={{
                  height: 4,
                  backgroundColor: "#E7EBEF",
                  borderRadius: 2,
                }}
              >
                <View
                  style={{
                    height: 4,
                    width: `${((counts[g] || 0) / peak) * 100}%`,
                    backgroundColor: "#1689EE",
                    borderRadius: 2,
                  }}
                />
              </View>
            </View>
          ))}
        </View>
        <StrengthDisplaySection
          name="muscles"
          title="细分肌群"
          items={Object.entries(muscleLabels).map(([key, label]) => ({
            id: key,
            label,
            content: (
              <View
                style={{
                  padding: 8,
                  borderRadius: 8,
                  backgroundColor: "#F4F7FA",
                }}
              >
                <Text style={s.hint}>
                  {label} · {regions[key] || 0} 组 ·{" "}
                  {volumeText(regionVolumes[key] || 0)}
                </Text>
              </View>
            ),
          }))}
        />
        {workouts.some((w) => w.sets_available === false) && (
          <Text style={s.hint}>
            本期部分训练没有可用组明细，肌群与容量为已读取部分。
          </Text>
        )}
      </Animated.View>
    </View>
  );
}

export function StrengthRecords({
  data,
  onOpen,
}: {
  data: GarminStrengthHubData;
  onOpen: (id: string) => void;
}) {
  return (
    <View style={s.card}>
      {!data.records?.length && (
        <Text style={s.hint}>暂无有明确重量的动作记录</Text>
      )}
      <StrengthDisplaySection
        name="records"
        title="各动作最大重量"
        items={(data.records || []).map((r) => ({
          id: r.id,
          label: r.name,
          content: (
            <Pressable
              accessibilityRole="button"
              key={r.id}
              onPress={() => onOpen(r.activity_id)}
              style={[
                s.row,
                {
                  paddingVertical: 9,
                  borderBottomWidth: 1,
                  borderColor: "#F0F2F4",
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "600" }}>{r.name}</Text>
                <Text style={s.hint}>
                  {r.date} · {r.reps} 次
                </Text>
              </View>
              <Text style={{ fontWeight: "700", color: "#0369A1" }}>
                {r.weight_kg} kg ›
              </Text>
            </Pressable>
          ),
        }))}
      />
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: "white", borderRadius: 22, padding: 16, gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  pill: { paddingHorizontal: 22, paddingVertical: 9, borderRadius: 10 },
  title: { fontSize: 17, fontWeight: "700", color: "#18181B" },
  hint: { fontSize: 12, lineHeight: 18, color: "#64748B" },
});
