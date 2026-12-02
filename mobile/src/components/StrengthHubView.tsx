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
  const [selectedDay,setSelectedDay]=useState<string|null>(null);
  const [data, setData] = useState<GarminStrengthHubData | null>(null);

  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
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
  const active = data?.months.find((m) => m.month === month);
  return (
    <View style={{ gap: 12 }}>
      <View style={s.hero}>
        <View style={s.row}>
          <Ionicons name="barbell" size={24} color="#34D399" />
          <Text style={s.heroTitle}>健身</Text>
        </View>
        {loading && <ActivityIndicator color="#34D399" />}
        <View style={s.row}>
          {[
            [data?.count ?? "—", "累计训练（次）"],
            [data?.total_hours ?? "—", "总时长（小时）"],
            [data?.total_calories ?? "—", "总消耗（kcal）"],
          ].map(([value, label]) => (
            <View key={label} style={s.stat}>
              <Text style={s.value}>{value}</Text>
              <Text style={s.heroLabel}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
      {!!message && <Text style={s.hint}>{message}</Text>}
      {data && (
        <StrengthOverview
          data={data}
          month={month}
          onSelectDay={setSelectedDay}
          onSelectMonth={(m) => {
            setMonth(m);setSelectedDay(null);
          }}
        />
      )}
      <View style={s.card}>
        <Text style={s.title}>{month} 训练记录</Text>
        {selectedDay && <Pressable onPress={()=>setSelectedDay(null)}><Text style={s.hint}>{selectedDay} · 显示整月</Text></Pressable>}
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
        <ScrollView
          nestedScrollEnabled
          style={{ maxHeight: 340 }}
          showsVerticalScrollIndicator
        >
          {active?.workouts.filter(w=>!selectedDay || w.date===selectedDay).map((w) => (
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
        </ScrollView>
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
