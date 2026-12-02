import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage, { subscribeStorage } from "../services/syncedStorage";
import { Ionicons } from "@expo/vector-icons";
import { KeyboardAwareSheet } from "./KeyboardAwareSheet";
import {
  GEAR_PRICES_KEY,
  parseGearPrices,
  parseGearPriceInput,
  gearCostPerKm,
  type GearPrices,
} from "../services/gearPricing";
import {
  BIKE_ACCESSORIES_KEY,
  BIKE_ACCESSORY_PRESETS,
  BIKE_REPLACEMENT_PRESETS,
  bikeAccessoriesSummary,
  bikeAccessoryInput,
  parseBikeAccessories,
  removeBikeAccessory,
  upsertBikeAccessory,
  type BikeAccessoriesMap,
  type BikeAccessory,
  type BikeAccessoryCategory,
} from "../services/bikeAccessories";
import type { GarminGearItem } from "../types";

type Preferences = { hidden: string[]; order: string[] };

function orderedGear(items: GarminGearItem[], order: string[]) {
  const position = new Map(order.map((id, index) => [id, index]));
  return [...items].sort(
    (a, b) =>
      (position.get(a.uuid) ?? Infinity) - (position.get(b.uuid) ?? Infinity),
  );
}

function parsePreferences(raw: string | null): Preferences {
  if (!raw) return { hidden: [], order: [] };
  const parsed = JSON.parse(raw);
  if (!parsed || !Array.isArray(parsed.hidden) || !Array.isArray(parsed.order))
    throw new Error("Invalid gear preferences");
  return {
    hidden: [
      ...new Set<string>(
        parsed.hidden.filter((id: unknown) => typeof id === "string"),
      ),
    ],
    order: [
      ...new Set<string>(
        parsed.order.filter((id: unknown) => typeof id === "string"),
      ),
    ],
  };
}

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function GearCard({
  items,
  sport,
}: {
  items: GarminGearItem[];
  sport: "running" | "cycling";
}) {
  const cycling = sport === "cycling";
  const gearLabel = cycling ? "自行车" : "跑鞋";
  const gear = items.filter(
    (g) =>
      (g.sport ||
        (/bike|bicycle/i.test(g.type)
          ? "cycling"
          : /shoe/i.test(g.type)
            ? "running"
            : null)) === sport,
  );
  const storageKey = "mydaily.gearPreferences." + sport;
  const [prices, setPrices] = useState<GearPrices | null>(null);
  const [priceError, setPriceError] = useState(false);
  const [pricedGear, setPricedGear] = useState<GarminGearItem | null>(null);
  const [priceInput, setPriceInput] = useState("");
  const [savingPrice, setSavingPrice] = useState(false);

  const [accessories, setAccessories] = useState<BikeAccessoriesMap | null>(
    null,
  );
  const [accessoryError, setAccessoryError] = useState(false);
  const [accessoryGear, setAccessoryGear] = useState<GarminGearItem | null>(
    null,
  );
  const [editingAccessoryId, setEditingAccessoryId] = useState<string | null>(
    null,
  );
  const [accessoryCategory, setAccessoryCategory] =
    useState<BikeAccessoryCategory>("replacement");
  const [accessoryName, setAccessoryName] = useState("");
  const [accessoryCost, setAccessoryCost] = useState("");
  const [accessoryDate, setAccessoryDate] = useState("");
  const [accessoryNote, setAccessoryNote] = useState("");
  const [savingAccessory, setSavingAccessory] = useState(false);

  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [draft, setDraft] = useState<Preferences>({ hidden: [], order: [] });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [readError, setReadError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        const next = parsePreferences(raw);
        if (live) {
          setPreferences(next);
          setReadError(false);
        }
      })
      .catch(() => {
        if (live) setReadError(true);
      });
    return () => {
      live = false;
    };
  }, [storageKey, retry]);

  useEffect(
    () =>
      subscribeStorage((keys) => {
        if (keys.includes(storageKey)) setRetry((value) => value + 1);
      }),
    [storageKey],
  );

  useEffect(() => {
    let live = true;
    const read = () =>
      AsyncStorage.getItem(GEAR_PRICES_KEY)
        .then((raw) => {
          const next = parseGearPrices(raw);
          if (live) {
            setPrices(next);
            setPriceError(false);
          }
        })
        .catch(() => {
          if (live) setPriceError(true);
        });
    void read();
    const off = subscribeStorage((keys) => {
      if (keys.includes(GEAR_PRICES_KEY)) void read();
    });
    return () => {
      live = false;
      off();
    };
  }, [retry]);

  useEffect(() => {
    if (!cycling) return;
    let live = true;
    const read = () =>
      AsyncStorage.getItem(BIKE_ACCESSORIES_KEY)
        .then((raw) => {
          const next = parseBikeAccessories(raw);
          if (live) {
            setAccessories(next);
            setAccessoryError(false);
          }
        })
        .catch(() => {
          if (live) setAccessoryError(true);
        });
    void read();
    const off = subscribeStorage((keys) => {
      if (keys.includes(BIKE_ACCESSORIES_KEY)) void read();
    });
    return () => {
      live = false;
      off();
    };
  }, [cycling, retry]);

  function editPrice(item: GarminGearItem) {
    if (!prices || savingPrice) return;
    setPricedGear(item);
    setPriceInput(
      prices[item.uuid] === undefined
        ? ""
        : (prices[item.uuid] / 100).toFixed(2),
    );
  }

  async function savePrice() {
    if (!pricedGear || !prices || savingPrice) return;
    let cents: number | null;
    try {
      cents = parseGearPriceInput(priceInput);
    } catch (e) {
      Alert.alert(
        `请核对${gearLabel}价格`,
        e instanceof Error ? e.message : "请输入有效价格",
      );
      return;
    }
    setSavingPrice(true);
    try {
      const latest = parseGearPrices(
        await AsyncStorage.getItem(GEAR_PRICES_KEY),
      );
      if (cents === null) delete latest[pricedGear.uuid];
      else latest[pricedGear.uuid] = cents;
      await AsyncStorage.setItem(GEAR_PRICES_KEY, JSON.stringify(latest));
      setPrices(latest);
      setPricedGear(null);
    } catch {
      Alert.alert("价格保存失败", "请稍后重试，原价格保留。");
    } finally {
      setSavingPrice(false);
    }
  }

  function openAddAccessory(item: GarminGearItem) {
    if (!accessories || savingAccessory) return;
    setAccessoryGear(item);
    setEditingAccessoryId(null);
    setAccessoryCategory("replacement");
    setAccessoryName("");
    setAccessoryCost("");
    setAccessoryDate(todayIsoDate());
    setAccessoryNote("");
  }

  function openEditAccessory(item: GarminGearItem, entry: BikeAccessory) {
    if (!accessories || savingAccessory) return;
    setAccessoryGear(item);
    setEditingAccessoryId(entry.id);
    setAccessoryCategory(entry.category);
    setAccessoryName(entry.name);
    setAccessoryCost(
      entry.costCents === null ? "" : (entry.costCents / 100).toFixed(2),
    );
    setAccessoryDate(entry.date ?? "");
    setAccessoryNote(entry.note);
  }

  async function saveAccessory() {
    if (!accessoryGear || !accessories || savingAccessory) return;
    let entry: BikeAccessory;
    try {
      entry = bikeAccessoryInput({
        id:
          editingAccessoryId ??
          `acc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: accessoryName,
        category: accessoryCategory,
        cost: accessoryCost,
        date: accessoryDate,
        note: accessoryNote,
      });
    } catch (e) {
      Alert.alert(
        "请核对配件信息",
        e instanceof Error ? e.message : "请填写有效的配件信息",
      );
      return;
    }
    setSavingAccessory(true);
    try {
      const latest = parseBikeAccessories(
        await AsyncStorage.getItem(BIKE_ACCESSORIES_KEY),
      );
      const next = upsertBikeAccessory(latest, accessoryGear.uuid, entry);
      await AsyncStorage.setItem(BIKE_ACCESSORIES_KEY, JSON.stringify(next));
      setAccessories(next);
      setAccessoryGear(null);
    } catch {
      Alert.alert("配件保存失败", "请稍后重试，原有记录已保留。");
    } finally {
      setSavingAccessory(false);
    }
  }

  function confirmDeleteAccessory() {
    if (!accessoryGear || !editingAccessoryId || savingAccessory) return;
    Alert.alert(
      "删除配件记录",
      `确定要删除「${accessoryName || "这条记录"}」吗？`,
      [
        { text: "取消", style: "cancel" },
        {
          text: "删除",
          style: "destructive",
          onPress: () => {
            void (async () => {
              setSavingAccessory(true);
              try {
                const latest = parseBikeAccessories(
                  await AsyncStorage.getItem(BIKE_ACCESSORIES_KEY),
                );
                const next = removeBikeAccessory(
                  latest,
                  accessoryGear.uuid,
                  editingAccessoryId,
                );
                await AsyncStorage.setItem(
                  BIKE_ACCESSORIES_KEY,
                  JSON.stringify(next),
                );
                setAccessories(next);
                setAccessoryGear(null);
              } catch {
                Alert.alert("删除失败", "请稍后重试。");
              } finally {
                setSavingAccessory(false);
              }
            })();
          },
        },
      ],
    );
  }

  const ordered = orderedGear(
    gear,
    editing ? draft.order : preferences?.order || [],
  );
  const displayed = editing
    ? ordered
    : ordered.filter((g) => !preferences?.hidden.includes(g.uuid));

  function beginEdit() {
    if (!preferences) return;
    setDraft({
      ...preferences,
      order: [
        ...ordered.map((g) => g.uuid),
        ...preferences.order.filter((id) => !gear.some((g) => g.uuid === id)),
      ],
    });
    setEditing(true);
  }

  async function finishEdit() {
    setSaving(true);
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(draft));
      setPreferences(draft);
      setEditing(false);
    } catch {
      Alert.alert("装备设置保存失败", "请重试。");
    } finally {
      setSaving(false);
    }
  }

  function move(id: string, direction: number) {
    const ids = ordered.map((g) => g.uuid);
    const index = ids.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setDraft((previous) => ({
      ...previous,
      order: [...ids, ...previous.order.filter((key) => !ids.includes(key))],
    }));
  }

  if (!gear.length) return null;

  const activePresets =
    accessoryCategory === "replacement"
      ? BIKE_REPLACEMENT_PRESETS
      : BIKE_ACCESSORY_PRESETS;

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons
          name={cycling ? "bicycle" : "footsteps"}
          size={18}
          color="#EC4899"
        />
        <Text style={styles.cardTitle}>
          {cycling ? "自行车与装备寿命追踪" : "跑鞋与装备寿命追踪"}
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={!preferences || saving}
          onPress={editing ? finishEdit : beginEdit}
          hitSlop={8}
        >
          <Text
            style={{
              color: "#0369A1",
              fontSize: 13,
              fontWeight: "600",
              opacity: preferences && !saving ? 1 : 0.4,
            }}
          >
            {saving ? "保存中…" : editing ? "完成" : "管理装备"}
          </Text>
        </Pressable>
      </View>
      {editing && (
        <Text style={[styles.footnote, { marginBottom: 10 }]}>
          勾选要显示的装备，使用上下箭头排序
        </Text>
      )}
      {readError ? (
        <Pressable onPress={() => setRetry((n) => n + 1)}>
          <Text style={styles.footnote}>读取装备设置失败，点此重试</Text>
        </Pressable>
      ) : !preferences ? (
        <ActivityIndicator color="#71717A" />
      ) : displayed.length === 0 ? (
        <Text style={styles.footnote}>
          当前装备均已隐藏，可在「管理装备」中重新显示
        </Text>
      ) : null}
      {preferences &&
        displayed.map((g, i) => {
          const pct = g.percent_used ?? 0;
          const nearLimit = pct >= 80;
          const cents = prices?.[g.uuid];
          const cost = gearCostPerKm(cents, g.distance_km);
          const bikeItems = cycling ? (accessories?.[g.uuid] ?? []) : [];
          const bikeSummary = cycling
            ? bikeAccessoriesSummary(bikeItems)
            : null;
          return (
            <View
              key={g.uuid || String(i)}
              style={{ gap: 6, marginTop: i > 0 ? 14 : 0 }}
            >
              {editing && (
                <View style={styles.legendRow}>
                  <Pressable
                    accessibilityRole="switch"
                    accessibilityLabel={g.name + "显示设置"}
                    accessibilityState={{
                      checked: !draft.hidden.includes(g.uuid),
                    }}
                    disabled={saving}
                    onPress={() =>
                      setDraft((previous) => ({
                        ...previous,
                        hidden: previous.hidden.includes(g.uuid)
                          ? previous.hidden.filter((id) => id !== g.uuid)
                          : [...previous.hidden, g.uuid],
                      }))
                    }
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 7,
                      flex: 1,
                      paddingVertical: 6,
                    }}
                  >
                    <Ionicons
                      name={
                        draft.hidden.includes(g.uuid)
                          ? "ellipse-outline"
                          : "checkmark-circle"
                      }
                      size={24}
                      color="#059669"
                    />
                    <Text style={styles.gearNameTxt}>
                      {draft.hidden.includes(g.uuid) ? "隐藏" : "显示"}
                    </Text>
                  </Pressable>
                  {[-1, 1].map((direction) => (
                    <Pressable
                      key={direction}
                      accessibilityRole="button"
                      accessibilityLabel={
                        (direction < 0 ? "上移" : "下移") + g.name
                      }
                      disabled={
                        saving ||
                        (direction < 0 ? i === 0 : i === displayed.length - 1)
                      }
                      onPress={() => move(g.uuid, direction)}
                      style={{
                        padding: 8,
                        opacity: (
                          direction < 0 ? i === 0 : i === displayed.length - 1
                        )
                          ? 0.3
                          : 1,
                      }}
                    >
                      <Ionicons
                        name={direction < 0 ? "arrow-up" : "arrow-down"}
                        size={20}
                        color="#0369A1"
                      />
                    </Pressable>
                  ))}
                </View>
              )}
              <View style={styles.legendRow}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    flex: 1,
                  }}
                >
                  {g.image_uri ? (
                    <Image
                      source={{ uri: g.image_uri }}
                      style={{ width: 46, height: 36, borderRadius: 6 }}
                      resizeMode="contain"
                    />
                  ) : (
                    <Ionicons
                      name={cycling ? "bicycle" : "footsteps"}
                      size={26}
                      color="#71717A"
                    />
                  )}
                  <Text style={[styles.gearNameTxt, { flexShrink: 1 }]}>
                    {g.name}
                  </Text>
                </View>
                <Text
                  style={[styles.gearKmTxt, nearLimit && { color: "#D97706" }]}
                >
                  {g.distance_km} / {g.max_km ?? "--"} km ({pct}%)
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${pct}%`,
                      backgroundColor:
                        g.dominant_color || (cycling ? "#059669" : "#EC4899"),
                    },
                  ]}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={g.name + "设置价格"}
                disabled={!prices || savingPrice}
                onPress={() => editPrice(g)}
                style={styles.priceRow}
              >
                <View style={styles.priceInline}>
                  {cents === undefined ? (
                    <>
                      <Text style={styles.priceText}>设置购买价格</Text>
                      <Text style={styles.priceMeta}>
                        填写价格后可计算每公里费用
                      </Text>
                    </>
                  ) : cost !== null ? (
                    <>
                      <Text style={styles.priceText}>
                        每公里 ¥{cost.toFixed(2)} / km
                      </Text>
                      <Text style={styles.priceMeta}>
                        购买价格 ¥{(cents / 100).toFixed(2)}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.priceText}>暂不计算每公里费用</Text>
                      <Text style={styles.priceMeta}>
                        购买价格 ¥{(cents / 100).toFixed(2)}
                      </Text>
                    </>
                  )}
                  <Text style={styles.priceMeta}>
                    已陪伴 {g.activities_count} 次
                  </Text>
                </View>
                <Ionicons name="create-outline" size={17} color="#0369A1" />
              </Pressable>
              {nearLimit && (
                <Text style={[styles.footnote, { color: "#B45309" }]}>
                  {cycling
                    ? "装备里程已达 80%，留意保养与零件磨损"
                    : "里程已超 80%，留意中底缓震衰减保护膝盖"}
                </Text>
              )}

              {cycling ? (
                <View style={styles.accessoryBox}>
                  <View style={styles.accessoryHeader}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.accessoryTitle}>配件与更换记录</Text>
                      {bikeSummary && bikeSummary.totalCount > 0 ? (
                        <Text style={styles.accessorySummary}>
                          共 {bikeSummary.totalCount} 项
                          {bikeSummary.pricedCount > 0
                            ? ` · 累计花费 ¥${(bikeSummary.totalCostCents / 100).toFixed(2)}`
                            : ""}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`为${g.name}添加配件`}
                      disabled={!accessories || savingAccessory}
                      onPress={() => openAddAccessory(g)}
                      style={[
                        styles.accessoryAddBtn,
                        (!accessories || savingAccessory) && { opacity: 0.4 },
                      ]}
                    >
                      <Ionicons name="add" size={14} color="#0369A1" />
                      <Text style={styles.accessoryAddTxt}>添加配件</Text>
                    </Pressable>
                  </View>
                  {accessoryError ? (
                    <Pressable onPress={() => setRetry((v) => v + 1)}>
                      <Text style={styles.footnote}>
                        配件记录读取失败，点此重试
                      </Text>
                    </Pressable>
                  ) : !accessories ? (
                    <ActivityIndicator size="small" color="#71717A" />
                  ) : bikeItems.length === 0 ? (
                    <Text style={styles.footnote}>
                      可记录内胎、外胎、后拨更换及花费，或添加码表、码表架等配件
                    </Text>
                  ) : (
                    <View style={{ gap: 6, marginTop: 4 }}>
                      {bikeItems.map((entry) => {
                        const isReplacement = entry.category === "replacement";
                        const metaParts: string[] = [];
                        if (entry.date) metaParts.push(entry.date);
                        if (entry.note) metaParts.push(entry.note);
                        return (
                          <Pressable
                            key={entry.id}
                            accessibilityRole="button"
                            accessibilityLabel={`编辑配件${entry.name}`}
                            onPress={() => openEditAccessory(g, entry)}
                            style={styles.accessoryRow}
                          >
                            <View
                              style={[
                                styles.categoryBadge,
                                isReplacement
                                  ? styles.categoryReplacement
                                  : styles.categoryAccessory,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.categoryBadgeTxt,
                                  isReplacement
                                    ? styles.categoryReplacementTxt
                                    : styles.categoryAccessoryTxt,
                                ]}
                              >
                                {isReplacement ? "更换" : "配件"}
                              </Text>
                            </View>
                            <View style={{ flex: 1, gap: 2 }}>
                              <Text style={styles.accessoryItemName}>
                                {entry.name}
                              </Text>
                              {metaParts.length > 0 ? (
                                <Text
                                  style={styles.accessoryItemMeta}
                                  numberOfLines={2}
                                >
                                  {metaParts.join(" · ")}
                                </Text>
                              ) : null}
                            </View>
                            {entry.costCents !== null ? (
                              <Text style={styles.accessoryItemCost}>
                                {entry.costCents === 0
                                  ? "免费"
                                  : `¥${(entry.costCents / 100).toFixed(2)}`}
                              </Text>
                            ) : null}
                            <Ionicons
                              name="chevron-forward"
                              size={15}
                              color="#94A3B8"
                            />
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              ) : null}
            </View>
          );
        })}
      {priceError ? (
        <Pressable onPress={() => setRetry((v) => v + 1)}>
          <Text style={styles.footnote}>{gearLabel}价格读取失败，点此重试</Text>
        </Pressable>
      ) : null}
      <KeyboardAwareSheet
        visible={pricedGear !== null}
        onClose={() => {
          if (!savingPrice) setPricedGear(null);
        }}
        header={
          <View style={styles.legendRow}>
            <Text style={styles.cardTitle}>{gearLabel}价格</Text>
            <Pressable
              disabled={savingPrice}
              onPress={() => setPricedGear(null)}
              accessibilityRole="button"
            >
              <Text>取消</Text>
            </Pressable>
          </View>
        }
        footer={
          <Pressable
            disabled={savingPrice}
            onPress={() => void savePrice()}
            style={styles.priceSave}
            accessibilityRole="button"
          >
            <Text style={{ color: "#FFF", fontWeight: "700" }}>
              {savingPrice ? "保存中…" : "保存价格"}
            </Text>
          </Pressable>
        }
      >
        <View style={{ padding: 20, gap: 14 }}>
          <Text style={styles.gearNameTxt}>{pricedGear?.name}</Text>
          <Text style={styles.footnote}>
            实际购买价格（人民币元），可填 0；留空保存可清除价格。
          </Text>
          <TextInput
            accessibilityLabel={`${gearLabel}购买价格（元）`}
            keyboardType="decimal-pad"
            value={priceInput}
            onChangeText={setPriceInput}
            editable={!savingPrice}
            placeholder={cycling ? "例如 6999.00" : "例如 899.00"}
            style={styles.priceInput}
          />
          <Text style={styles.footnote}>
            每公里成本 = 购买价格 ÷ 佳明累计使用里程。当前{" "}
            {pricedGear?.distance_km ?? 0} km，里程更新后自动重新计算。
          </Text>
          <Text style={styles.footnote}>
            价格保存在 MyDaily 本机，并随手动备份导出和恢复。
          </Text>
        </View>
      </KeyboardAwareSheet>
      <KeyboardAwareSheet
        visible={accessoryGear !== null}
        onClose={() => {
          if (!savingAccessory) setAccessoryGear(null);
        }}
        header={
          <View style={styles.legendRow}>
            <Text style={styles.cardTitle}>
              {editingAccessoryId ? "编辑自行车配件" : "添加自行车配件"}
            </Text>
            <Pressable
              disabled={savingAccessory}
              onPress={() => setAccessoryGear(null)}
              accessibilityRole="button"
            >
              <Text>取消</Text>
            </Pressable>
          </View>
        }
        footer={
          <View style={{ gap: 10 }}>
            <Pressable
              disabled={savingAccessory}
              onPress={() => void saveAccessory()}
              style={styles.priceSave}
              accessibilityRole="button"
            >
              <Text style={{ color: "#FFF", fontWeight: "700" }}>
                {savingAccessory ? "保存中…" : "保存配件"}
              </Text>
            </Pressable>
            {editingAccessoryId ? (
              <Pressable
                disabled={savingAccessory}
                onPress={confirmDeleteAccessory}
                style={styles.deleteBtn}
                accessibilityRole="button"
              >
                <Text style={styles.deleteBtnTxt}>删除这条记录</Text>
              </Pressable>
            ) : null}
          </View>
        }
      >
        <View style={{ padding: 20, gap: 14 }}>
          <Text style={styles.gearNameTxt}>{accessoryGear?.name}</Text>
          <View style={styles.segmentRow}>
            {(
              [
                { key: "replacement", label: "配件更换（内胎/外胎/后拨等）" },
                { key: "accessory", label: "随车配件（码表/码表架等）" },
              ] as const
            ).map((opt) => {
              const active = accessoryCategory === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  disabled={savingAccessory}
                  onPress={() => setAccessoryCategory(opt.key)}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.segmentTxt,
                      active && styles.segmentTxtActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>常用快捷选择</Text>
            <View style={styles.presetWrap}>
              {activePresets.map((preset) => (
                <Pressable
                  key={preset}
                  disabled={savingAccessory}
                  onPress={() => setAccessoryName(preset)}
                  style={[
                    styles.presetChip,
                    accessoryName.trim() === preset && styles.presetChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.presetChipTxt,
                      accessoryName.trim() === preset &&
                        styles.presetChipTxtActive,
                    ]}
                  >
                    {preset}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>配件名称</Text>
            <TextInput
              accessibilityLabel="配件名称"
              value={accessoryName}
              onChangeText={setAccessoryName}
              editable={!savingAccessory}
              placeholder={
                accessoryCategory === "replacement"
                  ? "例如 后轮内胎、GP5000 外胎、105 后拨"
                  : "例如 佳明码表、碳纤维码表架"
              }
              style={styles.formInput}
            />
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.fieldLabel}>花费（人民币元）</Text>
              <TextInput
                accessibilityLabel="配件花费（元）"
                keyboardType="decimal-pad"
                value={accessoryCost}
                onChangeText={setAccessoryCost}
                editable={!savingAccessory}
                placeholder="可留空，0 为免费"
                style={styles.formInput}
              />
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.fieldLabel}>日期（YYYY-MM-DD）</Text>
              <TextInput
                accessibilityLabel="更换或安装日期"
                value={accessoryDate}
                onChangeText={setAccessoryDate}
                editable={!savingAccessory}
                placeholder="例如 2026-12-02"
                style={styles.formInput}
              />
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.fieldLabel}>更换情况 / 备注（选填）</Text>
            <TextInput
              accessibilityLabel="更换情况或备注"
              value={accessoryNote}
              onChangeText={setAccessoryNote}
              editable={!savingAccessory}
              multiline
              numberOfLines={3}
              placeholder={
                accessoryCategory === "replacement"
                  ? "例如 后轮扎胎更换 TPU 内胎、已骑行 3200km 磨损更换"
                  : "例如 型号、安装位置或来源备注"
              }
              style={[styles.formInput, styles.noteInput]}
            />
          </View>
          <Text style={styles.footnote}>
            配件与更换记录保存在 MyDaily 本机，并随手动 JSON 备份导出和恢复。
          </Text>
        </View>
      </KeyboardAwareSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },
  priceInline: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: 8,
  },
  priceText: { fontSize: 13, fontWeight: "600", color: "#0369A1" },
  priceMeta: { fontSize: 12, color: "#71717A" },
  priceInput: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    padding: 14,
    fontSize: 20,
    color: "#18181B",
  },
  priceSave: {
    backgroundColor: "#167B74",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  deleteBtn: {
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    backgroundColor: "#FEF2F2",
  },
  deleteBtnTxt: {
    color: "#DC2626",
    fontSize: 13.5,
    fontWeight: "600",
  },
  accessoryBox: {
    marginTop: 4,
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 6,
  },
  accessoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  accessoryTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#18181B",
  },
  accessorySummary: {
    fontSize: 11.5,
    color: "#64748B",
  },
  accessoryAddBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "#E0F2FE",
  },
  accessoryAddTxt: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0369A1",
  },
  accessoryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  categoryBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  categoryReplacement: {
    backgroundColor: "#FEF3C7",
  },
  categoryAccessory: {
    backgroundColor: "#E0F2FE",
  },
  categoryBadgeTxt: {
    fontSize: 11,
    fontWeight: "700",
  },
  categoryReplacementTxt: {
    color: "#B45309",
  },
  categoryAccessoryTxt: {
    color: "#0369A1",
  },
  accessoryItemName: {
    fontSize: 13,
    fontWeight: "600",
    color: "#18181B",
  },
  accessoryItemMeta: {
    fontSize: 11.5,
    color: "#71717A",
    lineHeight: 16,
  },
  accessoryItemCost: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#0F766E",
  },
  segmentRow: {
    flexDirection: "row",
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
  },
  segmentBtnActive: {
    borderColor: "#0369A1",
    backgroundColor: "#E0F2FE",
  },
  segmentTxt: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
    textAlign: "center",
  },
  segmentTxtActive: {
    color: "#0369A1",
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#334155",
  },
  presetWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  presetChipActive: {
    backgroundColor: "#E0F2FE",
    borderColor: "#0369A1",
  },
  presetChipTxt: {
    fontSize: 12,
    color: "#475569",
    fontWeight: "500",
  },
  presetChipTxtActive: {
    color: "#0369A1",
    fontWeight: "700",
  },
  formInput: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#18181B",
    backgroundColor: "#FFFFFF",
  },
  noteInput: {
    minHeight: 74,
    textAlignVertical: "top",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.04)",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#18181B",
    flex: 1,
  },
  legendRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  gearNameTxt: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#18181B",
  },
  gearKmTxt: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#52525B",
  },
  progressTrack: {
    height: 9,
    backgroundColor: "#F4F4F5",
    borderRadius: 5,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#10B981",
    borderRadius: 5,
  },
  footnote: {
    fontSize: 12,
    color: "#71717A",
    marginTop: 2,
    lineHeight: 17,
  },
});
