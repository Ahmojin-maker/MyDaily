import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { MuscleBody, muscleLabels } from "./MuscleBody";
import type { GarminWorkoutDetail } from "../types";

export function WorkoutMuscles({ summary }: { summary: GarminWorkoutDetail["strength_summary"] }) {
  const groups = Object.entries(summary?.muscle_sets || {}).filter(([, n]) => n > 0);
  const regions = Object.entries(summary?.muscle_regions || {}).filter(([, n]) => n > 0);
  const volume = (n: number) => `${Math.round(n * 10) / 10} kg·次`;
  return <View style={s.card}>
    <Text style={s.title}>本次肌群训练分布</Text>
    {!summary?.sets_available ? <Text style={s.note}>本次训练暂无可用的动作组明细，无法计算肌群与容量。</Text> : <>
      <Text style={s.note}>训练容量 {volume(summary.volume_kg || 0)}</Text>
      <MuscleBody values={summary.muscle_regions || {}} />
      <Text style={s.title}>本次锻炼部位</Text>
      <View style={s.grid}>{groups.map(([name, count]) => <View key={name} style={s.tile}>
        <Text style={s.name}>{name}</Text><Text style={s.note}>{count} 组</Text>
        <Text style={s.value}>{volume(summary.muscle_volumes?.[name] || 0)}</Text>
      </View>)}</View>
      <Text style={s.title}>本次细分肌群</Text>
      {regions.map(([name, count]) => <View key={name} style={s.row}>
        <Text style={s.name}>{muscleLabels[name] || name}</Text>
        <Text style={s.note}>{count} 组 · {volume(summary.region_volumes?.[name] || 0)}</Text>
      </View>)}
      {!groups.length && <Text style={s.note}>没有已完成的有效动作组</Text>}
      <Text style={s.note}>按佳明有效组的重量 × 次数统计；自重或未记录重量按 0 计容量。肌群按动作推算，一组可涉及多个细分肌群，各肌群容量不宜相加作为总容量。</Text>
    </>}
  </View>;
}
const s = StyleSheet.create({
  card: { backgroundColor: "white", padding: 16, borderRadius: 22, gap: 12 },
  title: { fontSize: 16, fontWeight: "700", color: "#18181B" },
  note: { fontSize: 12, lineHeight: 18, color: "#64748B" },
  name: { fontSize: 14, fontWeight: "600", color: "#334155" },
  value: { fontSize: 13, fontWeight: "600", color: "#0284C7" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { width: "47%", padding: 12, gap: 5, backgroundColor: "#F4F7FA", borderRadius: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 6, paddingVertical: 7 },
});
