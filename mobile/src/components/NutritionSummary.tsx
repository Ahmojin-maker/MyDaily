import React, { useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Circle } from "react-native-svg";
import Storage, { subscribeStorage } from "../services/syncedStorage";
import { KeyboardAwareSheet } from "./KeyboardAwareSheet";

const KEY = "mydaily.nutritionPreferences.v1";
type Nutrient = "kcal" | "protein" | "carb" | "fat" | "water";
type Settings = {
  goals: Partial<Record<Nutrient, number>>;
  water: Record<string, number>;
};
const empty: Settings = { goals: {}, water: {} };
const rows = [
  { key: "protein", label: "蛋白", unit: "g", color: "#F4B453" },
  { key: "carb", label: "碳水", unit: "g", color: "#809FE9" },
  { key: "fat", label: "脂肪", unit: "g", color: "#EC7B8A" },
  { key: "water", label: "饮水", unit: "ml", color: "#34B6AE" },
] as const;
const round = (v: number) => Number(v.toFixed(1));
export function NutritionSummary({
  date,
  totals,
  onMeal,
  onWeight,
}: {
  date: string;
  totals: Record<"kcal" | "protein" | "carb" | "fat", number>;
  onMeal: (meal: string) => void;
  onWeight: () => void;
}) {
  const [settings, setSettings] = useState<Settings>(empty);
  const [loaded, setLoaded] = useState(false);
  const [panel, setPanel] = useState<"goals" | "water" | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [waterInput, setWaterInput] = useState("250");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () =>
      Storage.getItem(KEY)
        .then((raw) => {
          if (live) {
            setSettings(raw ? JSON.parse(raw) : empty);
            setLoaded(true);
          }
        })
        .catch(() => {
          if (live)
            Alert.alert("营养目标读取失败", "请稍后重试，现有数据不会被覆盖。");
        });
    void read();
    const off = subscribeStorage((keys) => {
      if (keys.includes(KEY)) void read();
    });
    return () => {
      live = false;
      off();
    };
  }, []);
  async function persist(next: Settings) {
    if (busy || !loaded) return;
    if (Object.values(next.water).some((n) => n > 100000)) {
      Alert.alert("当日饮水累计过大", "请核对输入量，单位为 ml。");
      return;
    }
    setBusy(true);
    try {
      await Storage.setItem(KEY, JSON.stringify(next));
      setSettings(next);
      setPanel(null);
    } catch {
      Alert.alert("保存失败", "请检查手机储存空间后重试");
    } finally {
      setBusy(false);
    }
  }
  function editGoals() {
    setDraft(
      Object.fromEntries(
        ["kcal", ...rows.map((r) => r.key)].map((k) => [
          k,
          String(settings.goals[k as Nutrient] ?? ""),
        ]),
      ),
    );
    setPanel("goals");
  }
  function saveGoals() {
    const goals: Settings["goals"] = {};
    for (const key of ["kcal", ...rows.map((r) => r.key)] as Nutrient[]) {
      const raw = draft[key]?.trim();
      if (!raw) continue;
      const n = Number(raw.replace(",", "."));
      if (!Number.isFinite(n) || n <= 0 || n > 100000) {
        Alert.alert("请填写有效目标", "目标须大于 0，留空表示未设置。");
        return;
      }
      goals[key] = n;
    }
    void persist({ ...settings, goals });
  }
  const actions: {
    label: string;
    icon: React.ComponentProps<typeof Ionicons>["name"];
    action: () => void;
  }[] = [
    { label: "早餐", icon: "cafe-outline", action: () => onMeal("早餐") },
    { label: "午餐", icon: "restaurant-outline", action: () => onMeal("午饭") },
    { label: "晚餐", icon: "pizza-outline", action: () => onMeal("晚餐") },
    { label: "加餐", icon: "nutrition-outline", action: () => onMeal("加餐") },
    { label: "饮水", icon: "water-outline", action: () => setPanel("water") },
    { label: "记体重", icon: "scale-outline", action: onWeight },
  ];
  return (
    <View style={s.card}>
      <Pressable
        onPress={editGoals}
        disabled={!loaded}
        accessibilityRole="button"
        accessibilityLabel="设置每日营养目标"
        style={s.energy}
      >
        <Text style={s.calories}>
          {round(totals.kcal)}{" "}
          <Text style={s.target}>
            / 目标 {settings.goals.kcal ?? "--"} 大卡
          </Text>
        </Text>
        <Ionicons name="options-outline" size={17} color="#969A9E" />
      </Pressable>
      <View style={s.rings}>
        {rows.map((r) => {
          const value =
            r.key === "water" ? settings.water[date] || 0 : totals[r.key];
          const goal = settings.goals[r.key];
          const ratio = goal ? value / goal : 0;
          return (
            <Pressable
              key={r.key}
              onPress={r.key === "water" ? () => setPanel("water") : editGoals}
              disabled={!loaded}
              accessibilityRole="button"
              accessibilityLabel={`${r.label} ${round(value)} ${r.unit}，目标 ${goal ?? "未设置"}`}
              style={s.metric}
            >
              <View style={s.circle}>
                <Svg width="100%" height="100%" viewBox="0 0 100 100">
                  <Circle
                    cx="50"
                    cy="50"
                    r="41"
                    fill={r.color + "08"}
                    stroke={r.color + "09"}
                    strokeWidth="17"
                  />
                  <Circle
                    cx="50"
                    cy="50"
                    r="41"
                    fill="none"
                    stroke={r.color + "25"}
                    strokeWidth="6"
                  />
                  <Circle
                    cx="50"
                    cy="50"
                    r="41"
                    fill="none"
                    stroke={r.color}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${Math.max(0.001, Math.min(1, ratio)) * 258} 258`}
                    rotation="-90"
                    origin="50,50"
                  />
                </Svg>
                <View style={s.center}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={s.value}>
                    {round(value)}
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={s.fraction}
                  >
                    {round(value)} / {goal ?? "--"}
                  </Text>
                </View>
              </View>
              <Text style={s.label}>
                {r.label} <Text style={s.unit}>({r.unit})</Text>
              </Text>
              <Text style={s.percent}>
                {goal ? `${Math.round(ratio * 100)}%` : "--"}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.actions}>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            onPress={a.action}
            disabled={!loaded}
            accessibilityRole="button"
            style={s.action}
          >
            <Ionicons name={a.icon} size={22} color="#3F4C47" />
            <Text style={s.actionText}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
      <KeyboardAwareSheet
        visible={panel !== null}
        onClose={() => setPanel(null)}
        header={
          <View style={s.header}>
            <Text style={s.heading}>
              {panel === "goals" ? "每日营养目标" : "记录饮水"}
            </Text>
            <Pressable onPress={() => setPanel(null)}>
              <Text>关闭</Text>
            </Pressable>
          </View>
        }
      >
        <View style={s.form}>
          {panel === "goals" ? (
            <>
              <Text style={s.hint}>留空表示尚未设置，圆环不推测营养目标。</Text>
              {(
                [{ key: "kcal", label: "热量", unit: "大卡" }, ...rows] as const
              ).map((r) => (
                <View key={r.key}>
                  <Text>
                    {r.label} ({r.unit})
                  </Text>
                  <TextInput
                    style={s.input}
                    value={draft[r.key] || ""}
                    onChangeText={(v) =>
                      setDraft((d) => ({ ...d, [r.key]: v }))
                    }
                    keyboardType="decimal-pad"
                    placeholder="未设置"
                  />
                </View>
              ))}
              <Pressable disabled={busy} style={s.save} onPress={saveGoals}>
                <Text style={s.saveText}>{busy ? "保存中…" : "保存目标"}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={s.hint}>
                {date} 已记录 {settings.water[date] || 0} ml，仅保存到 MyDaily。
              </Text>
              <TextInput
                style={s.input}
                value={waterInput}
                onChangeText={setWaterInput}
                keyboardType="number-pad"
                placeholder="本次饮水量（ml）"
              />
              <Pressable
                disabled={busy}
                style={s.save}
                onPress={() => {
                  const n = Number(waterInput);
                  if (
                    !waterInput.trim() ||
                    !Number.isFinite(n) ||
                    n <= 0 ||
                    n > 10000
                  ) {
                    Alert.alert("请填写 1–10000 ml 的饮水量");
                    return;
                  }
                  void persist({
                    ...settings,
                    water: {
                      ...settings.water,
                      [date]: (settings.water[date] || 0) + n,
                    },
                  });
                }}
              >
                <Text style={s.saveText}>记录本次饮水</Text>
              </Pressable>
              <Text style={s.hint}>纠正当日累计（ml，0 表示清空）</Text>
              <Pressable
                disabled={busy}
                style={s.save}
                onPress={() => {
                  const n = Number(waterInput);
                  if (
                    !waterInput.trim() ||
                    !Number.isFinite(n) ||
                    n < 0 ||
                    n > 100000
                  ) {
                    Alert.alert("请核对当日累计");
                    return;
                  }
                  void persist({
                    ...settings,
                    water: { ...settings.water, [date]: n },
                  });
                }}
              >
                <Text style={s.saveText}>将当日累计改为上方数值</Text>
              </Pressable>
            </>
          )}
        </View>
      </KeyboardAwareSheet>
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    backgroundColor: "#FFF",
    borderRadius: 24,
    overflow: "hidden",
    marginBottom: 16,
  },
  energy: {
    paddingHorizontal: 18,
    paddingTop: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  calories: { fontSize: 24, fontWeight: "700", color: "#111" },
  target: { fontSize: 14, fontWeight: "400", color: "#595E60" },
  rings: {
    flexDirection: "row",
    paddingHorizontal: 10,
    paddingVertical: 16,
    gap: 6,
  },
  metric: { flex: 1, alignItems: "center" },
  circle: { width: "84%", aspectRatio: 1, alignSelf: "center" },
  center: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 8,
    right: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  value: { fontSize: 19, fontWeight: "700", color: "#151719" },
  fraction: { fontSize: 10, color: "#929697", marginTop: 3 },
  label: { fontSize: 13, color: "#616767", marginTop: 6, fontWeight: "600" },
  unit: { fontWeight: "400", fontSize: 11 },
  percent: { fontSize: 11, color: "#94999A", marginTop: 4 },
  actions: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: "#E9EBEA",
    paddingVertical: 15,
    paddingHorizontal: 8,
  },
  action: { flex: 1, alignItems: "center", gap: 8 },
  actionText: { fontSize: 12, color: "#4F5553" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
  },
  heading: { fontSize: 18, fontWeight: "700" },
  form: { padding: 20, gap: 14 },
  hint: { fontSize: 13, lineHeight: 21, color: "#727875" },
  input: {
    borderWidth: 1,
    borderColor: "#E0E4E2",
    borderRadius: 12,
    padding: 13,
    marginTop: 8,
  },
  save: {
    backgroundColor: "#167B74",
    padding: 15,
    borderRadius: 12,
    alignItems: "center",
  },
  saveText: { color: "#FFF", fontWeight: "600" },
});
