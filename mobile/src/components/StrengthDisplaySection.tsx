import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import React, { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import Storage, { subscribeStorage } from "../services/syncedStorage";
import { KeyboardAwareSheet } from "./KeyboardAwareSheet";
type Preference = { expanded: boolean; pinned: string[] };
export function StrengthDisplaySection({
  name,
  title,
  items,
}: {
  name: "muscles" | "records";
  title: string;
  items: { id: string; label: string; content: React.ReactNode }[];
}) {
  const key = "mydaily.strengthDisplay." + name;
  const [prefs, setPrefs] = useState<Preference>({
    expanded: false,
    pinned: [],
  });
  const [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () =>
      Storage.getItem(key)
        .then((raw) => {
          const value = raw ? JSON.parse(raw) : { expanded: false, pinned: [] };
          if (live) {
            setPrefs(value);
            setLoaded(true);
          }
        })
        .catch(() => {
          if (live)
            Alert.alert("折叠偏好读取失败", "请稍后重试，未覆盖原设置。");
        });
    void read();
    const off = subscribeStorage((keys) => {
      if (keys.includes(key)) void read();
    });
    return () => {
      live = false;
      off();
    };
  }, [key]);
  async function save(next: Preference) {
    if (!loaded || busy) return;
    setBusy(true);
    try {
      await Storage.setItem(key, JSON.stringify(next));
      setPrefs(next);
    } catch {
      Alert.alert("设置保存失败", "请重试");
    } finally {
      setBusy(false);
    }
  }
  const visible = items.filter(
    (item) => prefs.expanded || prefs.pinned.includes(item.id),
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable
          disabled={!loaded || busy}
          accessibilityRole="button"
          accessibilityState={{ expanded: prefs.expanded }}
          accessibilityLabel={title + "折叠开关"}
          onPress={() => void save({ ...prefs, expanded: !prefs.expanded })}
          style={{ flex: 1, paddingVertical: 10 }}
        >
          <Text style={{ fontSize: 17, fontWeight: "700" }}>
            {title} {prefs.expanded ? "⌃" : "⌄"}
          </Text>
        </Pressable>
        <Pressable
          disabled={!loaded}
          accessibilityRole="button"
          accessibilityLabel={title + "选择折叠显示项"}
          onPress={() => setOpen(true)}
          style={{ paddingVertical: 10 }}
        >
          <Text style={{ color: "#0284C7" }}>显示项目</Text>
        </Pressable>
      </View>
      {!visible.length ? (
        <Text style={{ fontSize: 12, color: "#71717A" }}>
          {items.length
            ? "已折叠，可在「显示项目」选择保留项。"
            : "暂无可用记录"}
        </Text>
      ) : null}
      <Animated.View
        layout={LinearTransition.duration(180)}
        style={{
          flexDirection: name === "muscles" ? "row" : "column",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        {visible.map((item) => (
          <Animated.View
            entering={FadeIn.duration(180)}
            layout={LinearTransition.duration(180)}
            key={item.id}
            style={name === "muscles" ? { width: "46%" } : { width: "100%" }}
          >
            {item.content}
          </Animated.View>
        ))}
      </Animated.View>
      <KeyboardAwareSheet
        visible={open}
        onClose={() => setOpen(false)}
        header={
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <Text style={{ fontSize: 17, fontWeight: "700", flex: 1 }}>
              {title} · 折叠时保留显示
            </Text>
            <Pressable
              onPress={() => setOpen(false)}
              accessibilityRole="button"
            >
              <Text>完成</Text>
            </Pressable>
          </View>
        }
      >
        <View style={{ padding: 18, gap: 8 }}>
          <Text style={{ color: "#71717A" }}>
            勾选的项目在折叠时仍显示；展开时显示全部。
          </Text>
          {items.map((item) => (
            <Pressable
              key={item.id}
              disabled={busy}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: prefs.pinned.includes(item.id) }}
              onPress={() =>
                void save({
                  ...prefs,
                  pinned: prefs.pinned.includes(item.id)
                    ? prefs.pinned.filter((id) => id !== item.id)
                    : [...prefs.pinned, item.id],
                })
              }
              style={{ paddingVertical: 12 }}
            >
              <Text>
                {prefs.pinned.includes(item.id) ? "✓" : "○"} {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </KeyboardAwareSheet>
    </View>
  );
}
