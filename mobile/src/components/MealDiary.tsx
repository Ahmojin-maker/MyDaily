import Animated, { FadeIn } from "react-native-reanimated";
import { XunjiConnection } from "./XunjiConnection";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  changeDiary,
  loadDiary,
  subscribeDiary,
  syncMeals,
  type Food,
  type Entry,
  type Diary,
} from "../services/mealDiary";
import * as Picker from "expo-image-picker";
import { searchXunjiFoods } from "../services/xunji";
import foods from "../services/foods.json";
import { scanFoodLabel } from "../services/api";
import { NutritionSummary } from "./NutritionSummary";
import { KeyboardAwareSheet } from "./KeyboardAwareSheet";

const meals = ["早餐", "午饭", "晚餐", "加餐", "练前餐", "练后餐"];
const labels = {
  kcal: "热量 (kcal)",
  fat: "脂肪 (g)",
  carb: "碳水 (g)",
  protein: "蛋白质 (g)",
};
type Nutrient = keyof typeof labels;
const nutrients = Object.keys(labels) as Nutrient[];
const blank = { name: "", kcal: "", fat: "", carb: "", protein: "" };
const fmt = (n: number) => Number(n.toFixed(1));
const energy = (e: Entry) => (e.food.kcal * e.grams) / 100;
const id = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function Button({
  title,
  onPress,
  active = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[s.button, active && s.active, disabled && { opacity: 0.5 }]}
    >
      <Text style={{ color: active ? "white" : "#245548", fontWeight: "600" }}>
        {title}
      </Text>
    </Pressable>
  );
}

export function MealDiary({
  date,
  onWeight,
}: {
  date: string;
  onWeight: () => void;
}) {
  const [data, setData] = useState<Diary | null>(null);
  const [readError, setReadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [day, setDay] = useState(date);
  const [meal, setMeal] = useState(meals[0]);
  const [connectionOpen, setConnectionOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [food, setFood] = useState<Food | null>(null);
  const [draft, setDraft] = useState(blank);
  const [grams, setGrams] = useState("100");
  const [lookup, setLookup] = useState<{ term: string; foods: Food[] } | null>(
    null,
  );
  const [searchBusy, setSearchBusy] = useState(false);
  async function lookupFood() {
    const term = query.trim();
    if (!term) return;
    setSearchBusy(true);
    try {
      const result = await searchXunjiFoods(term);
      setLookup({ term, foods: result });
      if (!result.length) Alert.alert("训记没有找到匹配的食物");
    } catch (e) {
      Alert.alert("训记食物库", e instanceof Error ? e.message : "查询失败");
    } finally {
      setSearchBusy(false);
    }
  }
  const [query, setQuery] = useState("");
  const [scanning, setScanning] = useState(false);
  const scanId = useRef(0);
  const writing = useRef(false);
  useEffect(() => {
    let live = true;
    const unsubscribe = subscribeDiary((value) => {
      if (live) setData(value);
    });
    loadDiary()
      .then((saved) => {
        if (live) {
          setData(saved);
          setReadError(false);
        }
      })
      .catch(() => {
        if (live) setReadError(true);
      });
    return () => {
      live = false;
      unsubscribe();
    };
  }, [retry]);
  async function save(change: (latest: Diary) => Diary) {
    if (writing.current) return false;
    writing.current = true;
    try {
      await changeDiary(change);
      return true;
    } catch {
      Alert.alert("记录保存失败", "请检查手机储存空间后重试");
      return false;
    } finally {
      writing.current = false;
    }
  }
  function close() {
    scanId.current++;
    setScanning(false);
    setOpen(false);
  }
  function shiftDay(offset: number) {
    const d = new Date(day + "T12:00:00");
    d.setDate(d.getDate() + offset);
    setDay(
      [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0"),
      ].join("-"),
    );
  }
  const entries = data?.days[day] || [];
  const mealEntries = entries.filter((e) => e.meal === meal);
  function updateEntries(change: (items: Entry[]) => Entry[]) {
    return save((latest) => ({
      ...latest,
      days: { ...latest.days, [day]: change(latest.days[day] || []) },
    }));
  }
  async function addEntry() {
    const g = Number(grams);
    if (!food || !Number.isFinite(g) || g <= 0 || g > 10000)
      return Alert.alert("请填写有效的食用重量（克）");
    const entry: Entry = { id: id(), meal, food, grams: g, sync: "pending" };
    if (await updateEntries((items) => [...items, entry])) {
      close();
      void syncMeals();
    }
  }
  async function retrySync(e: Entry) {
    if (
      await updateEntries((items) =>
        items.map((row) =>
          row.id === e.id
            ? {
                ...row,
                sync: "pending",
                attempts: 0,
                nextTry: 0,
                error: undefined,
              }
            : row,
        ),
      )
    )
      void syncMeals();
  }
  async function addFood() {
    if (
      !data ||
      !draft.name.trim() ||
      nutrients.some(
        (k) =>
          !draft[k].trim() ||
          !Number.isFinite(Number(draft[k])) ||
          Number(draft[k]) < 0 ||
          Number(draft[k]) > (k === "kcal" ? 1000 : 100),
      )
    )
      return Alert.alert("请核对食物名称和全部四项每 100 克数值");
    const item = {
      id: id(),
      name: draft.name.trim(),
      kcal: Number(draft.kcal),
      fat: Number(draft.fat),
      carb: Number(draft.carb),
      protein: Number(draft.protein),
    };
    if (
      await save((latest) => ({ ...latest, custom: [item, ...latest.custom] }))
    ) {
      setFood(item);
      setEditing(false);
      setQuery(item.name);
    }
  }
  async function scan(camera: boolean) {
    const ticket = ++scanId.current;
    setScanning(true);
    try {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
        throw new Error("请在系统设置中允许相机权限，或选择相册图片。");
      const pick = camera
        ? Picker.launchCameraAsync
        : Picker.launchImageLibraryAsync;
      const res = await pick({
        mediaTypes: ["images"],
        quality: 0.55,
        base64: true,
      });
      if (res.canceled || ticket !== scanId.current) return;
      const image = res.assets[0].base64;
      if (!image) throw new Error("无法读取图片，请重新选择");
      const fields = await scanFoodLabel(image);
      if (ticket === scanId.current) {
        setDraft(fields);
        setEditing(true);
      }
    } catch (err) {
      if (ticket === scanId.current)
        Alert.alert(
          "识别未完成",
          err instanceof Error ? err.message : "请重试或手动填写",
        );
    } finally {
      if (ticket === scanId.current) setScanning(false);
    }
  }
  const matches = [...(data?.custom || []), ...foods].filter((f) =>
    f.name.includes(query.trim()),
  );
  return (
    <View>
      <NutritionSummary
        date={day}
        totals={
          Object.fromEntries(
            nutrients.map((k) => [
              k,
              entries.reduce((n, e) => n + (e.food[k] * e.grams) / 100, 0),
            ]),
          ) as Record<Nutrient, number>
        }
        onWeight={onWeight}
        onMeal={(m) => {
          setMeal(m);
          setChoosing(false);
          setEditing(false);
          setFood(null);
          setQuery("");
          setGrams("100");
          setOpen(true);
        }}
      />
      {entries.some(e=>e.sync!=="synced") && <Button title={`有 ${entries.filter(e=>e.sync!=="synced").length} 条饮食待同步 · 重试`} onPress={()=>{void syncMeals();}} />}
      <KeyboardAwareSheet
        visible={open}
        onClose={close}
        header={
          <View style={s.row}>
            <Text style={s.title}>
              {editing
                ? "添加食物营养"
                : meal + (choosing ? " · 记食物" : " · 饮食记录")}
            </Text>
            <Button title="关闭" onPress={close} />
          </View>
        }
      >
        <Animated.View key={`${choosing}-${editing}-${meal}`} entering={FadeIn.duration(180)}>
        <View style={s.row}><Text style={s.sub}>保存后自动同步训记 · 对应当前餐次</Text><Button title="训记连接" onPress={() => setConnectionOpen(v => !v)} /></View>
        {connectionOpen && <XunjiConnection diet />}
        {!choosing ? (
          <>
            <View style={s.card}>
              <View style={s.row}>
                <Text style={s.title}>饮食记录</Text>
                <Text style={s.sub}>{day}</Text>
              </View>
              <View style={s.row}>
                <Button title="‹ 前一天" onPress={() => shiftDay(-1)} />
                <Button title="后一天 ›" onPress={() => shiftDay(1)} />
              </View>
              <View style={s.wrap}>
                {meals.map((m) => (
                  <Button
                    key={m}
                    title={m}
                    active={meal === m}
                    onPress={() => setMeal(m)}
                  />
                ))}
              </View>
              <View style={s.row}>
                <Text style={s.heading}>
                  {meal} · {fmt(mealEntries.reduce((n, e) => n + energy(e), 0))}{" "}
                  kcal
                </Text>
                <Button
                  title="＋ 记食物"
                  disabled={!data}
                  onPress={() => {
                    setChoosing(true);
                    setEditing(false);
                    setFood(null);
                    setQuery("");
                    setGrams("100");
                    setOpen(true);
                  }}
                />
              </View>
              {readError ? (
                <Button
                  title="读取失败，点此重试"
                  onPress={() => setRetry((v) => v + 1)}
                />
              ) : (
                !mealEntries.length && (
                  <Text style={s.sub}>
                    {data ? "本餐还没有食物记录" : "正在读取记录…"}
                  </Text>
                )
              )}
              {mealEntries.map((e) => (
                <View key={e.id} style={s.row}>
                  <Text style={{ flex: 1 }}>
                    {e.food.name} · {e.grams} g · {fmt(energy(e))} kcal
                    {e.sync && (
                      <Text style={s.sub}>
                        {"\n"}
                        {e.sync === "synced"
                          ? "已同步训记"
                          : e.sync === "failed"
                            ? "同步失败"
                            : "等待同步训记"}
                        {e.error ? " · " + e.error : ""}
                      </Text>
                    )}
                  </Text>
                  {e.sync === "failed" && (
                    <Button title="重试" onPress={() => retrySync(e)} />
                  )}
                  <Button
                    disabled={e.sync === "pending"}
                    title="移除"
                    onPress={() =>
                      Alert.alert(
                        "从 MyDaily 移除？",
                        e.sync
                          ? e.food.name + "（仅移除本地记录）"
                          : e.food.name,
                        [
                          { text: "取消" },
                          {
                            text: "移除",
                            onPress: () =>
                              void updateEntries((items) =>
                                items.filter((x) => x.id !== e.id),
                              ),
                          },
                        ],
                      )
                    }
                  />
                </View>
              ))}
            </View>
          </>
        ) : (
          <>
            <Button
              title="‹ 返回本餐记录"
              onPress={() => {
                setChoosing(false);
                setEditing(false);
              }}
            />
            <View style={s.form}>
              {editing ? (
                <>
                  <Text style={s.heading}>核对每 100 g 营养成分</Text>
                  {(["name", ...nutrients] as const).map((k) => (
                    <View key={k}>
                      <Text style={s.sub}>
                        {k === "name" ? "食物名称" : labels[k]}
                      </Text>
                      <TextInput
                        style={s.input}
                        value={draft[k]}
                        onChangeText={(v) =>
                          setDraft((old) => ({ ...old, [k]: v }))
                        }
                        keyboardType={k === "name" ? "default" : "decimal-pad"}
                      />
                    </View>
                  ))}
                  <Button title="保存食物并选择份量" active onPress={addFood} />
                  <Button title="返回选择" onPress={() => setEditing(false)} />
                </>
              ) : (
                <>
                  <TextInput
                    placeholder="搜索食物名称"
                    value={query}
                    onChangeText={setQuery}
                    style={s.input}
                  />
                  <Button
                    title={searchBusy ? "正在查询训记…" : "查询训记食物库"}
                    disabled={!query.trim() || searchBusy}
                    onPress={lookupFood}
                  />
                  {lookup?.term === query.trim() &&
                    lookup.foods.map((f) => (
                      <Button
                        key={f.id}
                        title={f.name + " · " + f.kcal + " kcal/100g"}
                        active={food?.id === f.id}
                        onPress={() => setFood(f)}
                      />
                    ))}
                  <ScrollView
                    horizontal
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={s.strip}
                  >
                    {matches.map((f) => (
                      <Button
                        key={f.id}
                        title={f.name}
                        active={food?.id === f.id}
                        onPress={() => setFood(f)}
                      />
                    ))}
                  </ScrollView>
                  {!matches.length &&
                    !(lookup?.term === query.trim() && lookup.foods.length) && (
                      <Text style={s.sub}>
                        没有匹配的食物，可手动添加或扫描包装。
                      </Text>
                    )}
                  {food && (
                    <>
                      <Text style={s.heading}>{food.name} · 每 100 g</Text>
                      <Text style={s.sub}>
                        {food.kcal} kcal · 蛋白质 {food.protein} g · 碳水{" "}
                        {food.carb} g · 脂肪 {food.fat} g
                      </Text>
                      <Text>食用重量（克）</Text>
                      <TextInput
                        style={s.input}
                        keyboardType="decimal-pad"
                        value={grams}
                        onChangeText={setGrams}
                      />
                      <Text style={s.sub}>
                        {day} · {meal} · {food.name} · {grams || 0} g
                      </Text>
                      <Button
                        active
                        title={
                          "保存并同步训记 · " +
                          meal +
                          " · " +
                          fmt((food.kcal * (Number(grams) || 0)) / 100) +
                          " kcal"
                        }
                        onPress={addEntry}
                      />
                    </>
                  )}
                  <View style={s.wrap}>
                    <Button
                      title="手动添加"
                      disabled={scanning}
                      onPress={() => {
                        setDraft({ ...blank, name: query });
                        setEditing(true);
                      }}
                    />
                    <Button
                      title="拍营养表"
                      disabled={scanning}
                      onPress={() => scan(true)}
                    />
                    <Button
                      title="从相册识别"
                      disabled={scanning}
                      onPress={() => scan(false)}
                    />
                  </View>
                  <Text style={s.sub}>
                    {scanning
                      ? "正在读取营养表…"
                      : "扫描会将所选照片发送至 Gemini 识别。请核对数值后保存。"}
                  </Text>
                  <Text style={s.sub}>
                    常见食物参考值来自 USDA FoodData
                    Central；包装食品可使用自己的标签。
                  </Text>
                </>
              )}
            </View>
          </>
        )}
        </Animated.View>
      </KeyboardAwareSheet>
    </View>
  );
}

const s = StyleSheet.create({
  card: { padding: 16, borderRadius: 20, backgroundColor: "white", gap: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  strip: { gap: 6, paddingVertical: 4 },
  form: { gap: 12, padding: 16 },
  title: { fontSize: 18, fontWeight: "700", color: "#172A22" },
  heading: { fontSize: 15, fontWeight: "600" },
  energy: { color: "#047857", fontWeight: "700" },
  sub: { color: "#53655C", fontSize: 13, lineHeight: 19 },
  button: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#EDF4EF",
  },
  active: { backgroundColor: "#11664D" },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5CD",
    borderRadius: 10,
    padding: 10,
    color: "#18251C",
  },
});
