import Animated, { FadeInDown, FadeOutUp } from "react-native-reanimated";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage, { subscribeStorage } from "../services/syncedStorage";
import {
  CIGARETTES_KEY,
  deductCigarette,
  cigaretteInput,
  parseCigarettes,
  type Cigarette,
} from "../services/cigarettes";
import { KeyboardAwareSheet } from "./KeyboardAwareSheet";

export function CigaretteCard() {
  const [undo,setUndo]=useState<{id:string; remaining:number}|null>(null);
  const [rows, setRows] = useState<Cigarette[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [remaining, setRemaining] = useState("");
  const [price, setPrice] = useState("");
  const [tar, setTar] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [celebration, setCelebration] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const animationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (animationTimer.current) clearTimeout(animationTimer.current);
    },
    [],
  );
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const value = parseCigarettes(
          await AsyncStorage.getItem(CIGARETTES_KEY),
        );
        if (live) {
          setRows(value);
          setReady(true);
          setError("");
        }
      } catch {
        if (live) setError("香烟记录读取失败，请重新进入页面或从备份恢复。");
      }
    };
    void load();
    const off = subscribeStorage((keys) => {
      if (keys.includes(CIGARETTES_KEY)) void load();
    });
    return () => {
      live = false;
      off();
    };
  }, []);
  const open = (row?: Cigarette) => {
    setEditing(row?.id || "new");
    setName(row?.name || "");
    setRemaining(String(row?.remaining ?? ""));
    setPrice(row?.priceCents == null ? "" : String(row.priceCents / 100));
    setTar(row?.tarMg == null ? "" : String(row.tarMg));
  };
  const change = async (remove = false) => {
    if (saving.current || !ready || editing === null) return;
    saving.current = true;
    setBusy(true);
    try {
      const latest = parseCigarettes(
        await AsyncStorage.getItem(CIGARETTES_KEY),
      );
      const id =
        editing === "new"
          ? `cig-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
          : editing;
      const row = remove
        ? null
        : cigaretteInput(id, name, remaining, price, tar);
      const next = latest.filter((item) => item.id !== id);
      if (row) next.push(row);
      await AsyncStorage.setItem(CIGARETTES_KEY, JSON.stringify(next));
      setRows(next);
      setEditing(null);
    } catch (e) {
      Alert.alert("未保存", e instanceof Error ? e.message : "请稍后重试");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const deduct = async (id: string, action: string) => {
    if (saving.current || !ready) return;
    saving.current = true;
    setBusy(true);
    try {
      const latest = parseCigarettes(
        await AsyncStorage.getItem(CIGARETTES_KEY),
      );
      if (!latest.find((row) => row.id === id)?.remaining) return;
      const next = deductCigarette(latest, id);
      await AsyncStorage.setItem(CIGARETTES_KEY, JSON.stringify(next));
      setRows(next);
      setUndo({id,remaining:next.find(r=>r.id===id)!.remaining});
      if (animationTimer.current) clearTimeout(animationTimer.current);
      setCelebration({
        id: (celebration?.id ?? 0) + 1,
        text: action === "抽一根" ? "严肃充碳" : "都是哥们",
      });
      animationTimer.current = setTimeout(() => setCelebration(null), 1500);
    } catch (e) {
      Alert.alert("库存未更新", e instanceof Error ? e.message : "请稍后重试");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return (
    <View style={s.card}>
      {celebration && (
        <Animated.View
          key={celebration.id}
          entering={FadeInDown.duration(220)}
          exiting={FadeOutUp.duration(180)}
          pointerEvents="box-none"
          style={s.celebration}
        >
          <Text accessibilityLiveRegion="polite" style={s.celebrationText}>
            {celebration.text}
          </Text>
        </Animated.View>
      )}
      {undo && <Pressable disabled={busy} onPress={async()=>{if(saving.current)return;saving.current=true;setBusy(true);try{const latest=parseCigarettes(await AsyncStorage.getItem(CIGARETTES_KEY));const row=latest.find(r=>r.id===undo.id);if(row && row.remaining===undo.remaining){const restored=latest.map(r=>r.id===undo.id?{...r,remaining:r.remaining+1}:r);await AsyncStorage.setItem(CIGARETTES_KEY,JSON.stringify(restored));setRows(restored);}setUndo(null);}catch{Alert.alert("撤销失败","请重试");}finally{saving.current=false;setBusy(false);}}}><Text>剩 {undo.remaining} 根 · 撤销上次扣减</Text></Pressable>}
      <View style={s.row}>
        <Text style={s.title}>抽烟</Text>
        <Pressable
          accessibilityRole="button"
          disabled={!ready || busy}
          onPress={() => open()}
          style={s.button}
        >
          <Text style={s.link}>＋ 添加香烟</Text>
        </Pressable>
      </View>
      {error ? (
        <Text style={s.note}>{error}</Text>
      ) : !ready ? (
        <ActivityIndicator />
      ) : !rows.length ? (
        <Text style={s.note}>添加香烟，记录库存、价格和焦油含量。</Text>
      ) : (
        rows.map((row) => (
          <View key={row.id} style={s.item}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`编辑${row.name}`}
              disabled={busy}
              onPress={() => open(row)}
              style={{ gap: 7 }}
            >
              <View style={s.row}>
                <Text style={s.name}>{row.name}</Text>
                <Text style={s.count}>剩余 {row.remaining} 根 ›</Text>
              </View>
              <Text style={s.note}>
                价格{" "}
                {row.priceCents === null
                  ? "未填写"
                  : `¥${(row.priceCents / 100).toFixed(2)}`}{" "}
                · 每支焦油 {row.tarMg === null ? "未填写" : `${row.tarMg} mg`}
              </Text>
            </Pressable>
            <View style={s.actions}>
              {["抽一根", "散一根"].map((action, index) => (
                <Pressable
                  key={action}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.name}${action}`}
                  disabled={busy || row.remaining === 0}
                  onPress={() => void deduct(row.id, action)}
                  style={[
                    s.stockButton,
                    index === 0 ? s.smokeButton : s.shareButton,
                    (busy || row.remaining === 0) && { opacity: 0.4 },
                  ]}
                >
                  <Text
                    style={{
                      color: index === 0 ? "#0369A1" : "#475569",
                      fontWeight: "600",
                    }}
                  >
                    {action}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))
      )}
      <KeyboardAwareSheet
        visible={editing !== null}
        onClose={() => {
          if (!saving.current) setEditing(null);
        }}
        header={
          <View style={s.row}>
            <Text style={s.title}>
              {editing === "new" ? "添加香烟" : "编辑香烟"}
            </Text>
            <Pressable
              disabled={busy}
              onPress={() => setEditing(null)}
              style={s.button}
            >
              <Text style={s.link}>取消</Text>
            </Pressable>
          </View>
        }
      >
        <View style={{ gap: 14 }}>
          <Text style={s.note}>名称／品牌</Text>
          <TextInput
            accessibilityLabel="香烟名称"
            value={name}
            onChangeText={setName}
            maxLength={80}
            placeholder="例如：品牌与型号"
            style={s.input}
          />
          <Text style={s.note}>剩余根数</Text>
          <TextInput
            accessibilityLabel="剩余根数"
            value={remaining}
            onChangeText={setRemaining}
            keyboardType="number-pad"
            placeholder="0"
            style={s.input}
          />
          <Text style={s.note}>购买价格（元，可留空）</Text>
          <TextInput
            accessibilityLabel="香烟价格"
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder="填写这份香烟的价格"
            style={s.input}
          />
          <Text style={s.note}>每支焦油含量（mg，可留空）</Text>
          <TextInput
            accessibilityLabel="每支焦油含量"
            value={tar}
            onChangeText={setTar}
            keyboardType="decimal-pad"
            placeholder="按包装标注填写"
            style={s.input}
          />
          <Pressable
            disabled={busy}
            onPress={() => void change()}
            style={s.save}
          >
            <Text style={{ color: "white", fontWeight: "700" }}>
              {busy ? "保存中…" : "保存"}
            </Text>
          </Pressable>
          {editing !== "new" && (
            <Pressable
              disabled={busy}
              style={s.button}
              onPress={() =>
                Alert.alert("删除香烟", "确定删除这条香烟记录？", [
                  { text: "取消", style: "cancel" },
                  {
                    text: "删除",
                    style: "destructive",
                    onPress: () => void change(true),
                  },
                ])
              }
            >
              <Text style={{ color: "#DC2626" }}>删除这条记录</Text>
            </Pressable>
          )}
        </View>
      </KeyboardAwareSheet>
    </View>
  );
}
const s = StyleSheet.create({
  celebration: {
    position: "absolute",
    top: 6,
    alignSelf: "center",
    zIndex: 20,
    backgroundColor: "#172A32",
    borderRadius: 24,
    paddingVertical: 13,
    paddingHorizontal: 28,
    elevation: 8,
  },
  celebrationText: {
    color: "#FFF",
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: 2,
  },
  card: { backgroundColor: "white", borderRadius: 22, padding: 18, gap: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: { fontSize: 17, fontWeight: "700", color: "#18181B" },
  name: { fontSize: 15, fontWeight: "600", color: "#334155", flex: 1 },
  count: { fontSize: 14, fontWeight: "600", color: "#0369A1" },
  note: { fontSize: 12, lineHeight: 19, color: "#64748B" },
  link: { color: "#0284C7", fontWeight: "600" },
  button: { paddingVertical: 10, minHeight: 44, justifyContent: "center" },
  item: { padding: 14, backgroundColor: "#F4F7FA", borderRadius: 14, gap: 7 },
  actions: { flexDirection: "row", gap: 10, marginTop: 5 },
  stockButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  smokeButton: { backgroundColor: "#E0F2FE" },
  shareButton: { backgroundColor: "#E8EDF2" },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    padding: 12,
    borderRadius: 12,
    fontSize: 16,
    color: "#18181B",
  },
  save: {
    backgroundColor: "#0284C7",
    borderRadius: 14,
    padding: 15,
    alignItems: "center",
  },
});
