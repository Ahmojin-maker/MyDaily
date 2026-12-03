import React, { useEffect, useRef, useState } from "react";
import {
  AppState,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  appIcons,
  changeAppIcon,
  readAppIcon,
  type IconState,
} from "../services/appIcons";

export function Personalization() {
  const [state, setState] = useState<IconState | null>(null);
  const [preview, setPreview] = useState("default");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const submitting = useRef(false);
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    let revision = 0;
    const refresh = () => {
      if (submitting.current) return;
      const request = ++revision;
      void readAppIcon()
        .then((value) => {
          if (live.current && request === revision && !submitting.current) {
            setState(value);
            if (value.supported) setPreview(value.name);
          }
        })
        .catch(() => {
          if (live.current) setMessage("图标状态读取失败，返回本页可重试");
        });
    };
    refresh();
    const subscription = AppState.addEventListener("change", (value) => {
      if (value === "active") refresh();
    });
    return () => {
      live.current = false;
      subscription.remove();
    };
  }, []);
  async function choose(name: string) {
    if (!state || submitting.current) return;
    if (!state.supported) {
      setPreview(name);
      return;
    }
    if (name === state.name) return;
    submitting.current = true;
    setBusy(true);
    setMessage("");
    try {
      await changeAppIcon(name);
      const actual = await readAppIcon();
      if (live.current) {
        setState(actual);
        setPreview(actual.name);
        setMessage(
          actual.name === name
            ? "桌面图标已更换"
            : "系统尚未确认更换，请稍后重试",
        );
      }
    } catch (error) {
      if (live.current)
        setMessage(
          error instanceof Error ? error.message : "图标切换失败，请重试",
        );
    } finally {
      submitting.current = false;
      if (live.current) setBusy(false);
    }
  }
  const selected =
    appIcons.find((icon) => icon.name === preview) || appIcons[0];
  return (
    <View style={s.card}>
      <Text style={s.title}>桌面图标</Text>
      <View style={s.header}>
        <Image source={selected.image} style={s.large} />
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.title}>MyDaily</Text>
          <Text style={s.hint}>
            {!state
              ? "正在读取图标…"
              : state.supported
                ? "选择图标即可更换桌面外观"
                : "图标效果预览"}
          </Text>
        </View>
      </View>
      {state && !state.supported && (
        <Text style={s.hint}>
          {Platform.OS === "ios"
            ? "当前环境可预览图标，安装包含此功能的新版 IPA 后可切换桌面图标。"
            : "桌面图标切换适用于独立 iOS 包，当前页面展示图标预览。"}
        </Text>
      )}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={s.hint}>
          {message}
        </Text>
      )}
      {busy && (
        <Text accessibilityLiveRegion="polite" style={s.hint}>
          正在更换图标…
        </Text>
      )}
      <View style={s.grid}>
        {appIcons.map((icon) => (
          <Pressable
            key={icon.name}
            accessibilityRole="button"
            accessibilityLabel={icon.label}
            accessibilityState={{
              selected: preview === icon.name,
              disabled: !state || busy,
            }}
            disabled={!state || busy}
            onPress={() => void choose(icon.name)}
            style={[
              s.option,
              preview === icon.name && s.selected,
              busy && { opacity: 0.5 },
            ]}
          >
            <Image source={icon.image} style={s.thumb} />
            <Text style={s.label}>{icon.label}</Text>
            <Text style={s.status}>
              {state?.supported && state.name === icon.name
                ? "正在使用"
                : !state?.supported && preview === icon.name
                  ? "预览中"
                  : " "}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: "white", borderRadius: 20, padding: 16, gap: 16 },
  title: { fontSize: 17, fontWeight: "700", color: "#18181B" },
  header: { flexDirection: "row", alignItems: "center", gap: 16 },
  large: { width: 82, height: 82, borderRadius: 18 },
  hint: { fontSize: 12, lineHeight: 19, color: "#64748B" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  option: {
    width: "31%",
    alignItems: "center",
    paddingVertical: 10,
    gap: 7,
    borderWidth: 2,
    borderColor: "transparent",
    borderRadius: 16,
    backgroundColor: "#F5F5F4",
  },
  selected: { borderColor: "#059669", backgroundColor: "#ECFDF5" },
  thumb: { width: 64, height: 64, borderRadius: 14 },
  label: { fontSize: 12, color: "#334155" },
  status: { fontSize: 10, color: "#047857" },
});
