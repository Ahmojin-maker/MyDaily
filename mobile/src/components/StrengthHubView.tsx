import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { GarminStrengthHubData } from "../types";
import {
  StrengthOverview,
  MuscleDistribution,
  StrengthRecords,
} from "./StrengthAnalytics";
import { fetchGarminStrengthHub } from "../services/api";

export function StrengthHubView({
  onOpenWorkoutDetail,
  refreshVersion = 0,
}: {
  onOpenWorkoutDetail: (id: string) => void;
  refreshVersion?: number;
}) {
  const [data, setData] = useState<GarminStrengthHubData | null>(null);
  const [showRecords, setShowRecords] = useState(false);
  const [month, setMonth] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    fetchGarminStrengthHub(refreshVersion > 0, (saved) => {
      if (live) {
        setData(saved);
        setLoading(false);
        setMessage("展示本机缓存，正在后台更新");
      }
    })
      .then((result) => {
        if (live) {
          setData(result.data);
          setMessage(result.offline ? "当前展示上次同步的力量训练记录" : "");
        }
      })
      .catch((e) => {
        if (live) setMessage(e instanceof Error ? e.message : "读取失败");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [refreshVersion]);
  const active = data?.months.find((m) => m.month === month) || data?.months[0];
  return (
    <View style={{ gap: 12 }}>
      <View style={s.hero}>
        <View style={s.row}>
          <Ionicons name="barbell" size={24} color="#34D399" />
          <Text style={s.heroTitle}>佳明力量训练</Text>
        </View>
        {loading && <ActivityIndicator color="#34D399" />}
        <View style={s.row}>
          {[
            [data?.count ?? 0, "累计训练（次）"],
            [data?.total_hours ?? 0, "总时长（小时）"],
            [data?.total_calories ?? 0, "总消耗（kcal）"],
          ].map(([value, label]) => (
            <View key={label} style={s.stat}>
              <Text style={s.value}>{value}</Text>
              <Text style={s.heroLabel}>{label}</Text>
            </View>
          ))}
        </View>
        <Text style={s.heroLabel}>
          本周健身 {data?.week_count ?? 0} 次 · {data?.week_duration || "0分钟"}
        </Text>
      </View>
      {!!message && <Text style={s.hint}>{message}</Text>}
      {data && active && (
        <StrengthOverview
          data={data}
          month={active.month}
          onSelectMonth={(m) => {
            setMonth(m);
            setShowRecords((v) => !v);
          }}
        />
      )}
      <View style={s.card}>
        <Pressable onPress={() => setShowRecords((v) => !v)}>
          <Text style={s.title}>
            {showRecords ? "收起训练记录 ‹" : "展开每月训练记录 ›"}
          </Text>
        </Pressable>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {data?.months.map((m) => (
            <Pressable
              key={m.month}
              onPress={() => {
                setMonth(m.month);
                setShowRecords(true);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: active?.month === m.month }}
              style={[
                s.month,
                active?.month === m.month && { backgroundColor: "#D1FAE5" },
              ]}
            >
              <Text>{m.month}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {active && (
          <Text style={s.hint}>
            {active.count} 次 · {active.duration_text} · {active.calories} kcal
          </Text>
        )}
        {!loading && !active?.workouts.length && (
          <Text style={s.hint}>该月暂无佳明力量训练记录</Text>
        )}
        {showRecords &&
          active?.workouts.map((w) => (
            <Pressable
              key={w.id}
              style={s.workout}
              onPress={() => onOpenWorkoutDetail(w.id)}
              accessibilityRole="button"
            >
              <Ionicons name="barbell-outline" size={23} color="#059669" />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.name}>{w.name}</Text>
                <Text style={s.hint}>
                  {w.date} {w.start_time} · {w.duration_text}
                </Text>
                <Text style={s.hint}>
                  {[
                    w.calories != null ? w.calories + " kcal" : null,
                    w.avg_hr ? "均心 " + w.avg_hr : null,
                    w.total_sets ? "共 " + w.total_sets + " 组" : null,
                    w.total_reps ? w.total_reps + " 次" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
            </Pressable>
          ))}
      </View>
      {data && <MuscleDistribution data={data} />}
      {data && <StrengthRecords data={data} onOpen={onOpenWorkoutDetail} />}
    </View>
  );
}
const s = StyleSheet.create({
  hero: { backgroundColor: "#171B24", borderRadius: 22, padding: 18, gap: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  heroTitle: { fontSize: 19, fontWeight: "700", color: "white" },
  stat: { flex: 1, gap: 6 },
  value: { fontSize: 23, fontWeight: "700", color: "white" },
  heroLabel: { fontSize: 12, color: "#CBD5E1" },
  card: { backgroundColor: "white", padding: 16, borderRadius: 22, gap: 12 },
  title: { fontSize: 17, fontWeight: "700", color: "#18181B" },
  hint: { fontSize: 12, color: "#71717A", lineHeight: 18 },
  month: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
  },
  workout: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    borderTopWidth: 1,
    borderColor: "#F1F5F9",
    paddingVertical: 12,
  },
  name: { fontSize: 14, fontWeight: "600", color: "#18181B" },
});
