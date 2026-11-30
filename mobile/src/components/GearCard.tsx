import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage, { subscribeStorage } from '../services/syncedStorage';
import { Ionicons } from '@expo/vector-icons';
import type { GarminGearItem } from '../types';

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
    throw new Error('Invalid gear preferences');
  return {
    hidden: [
      ...new Set<string>(
        parsed.hidden.filter((id: unknown) => typeof id === 'string'),
      ),
    ],
    order: [
      ...new Set<string>(
        parsed.order.filter((id: unknown) => typeof id === 'string'),
      ),
    ],
  };
}

export function GearCard({
  items,
  sport,
}: {
  items: GarminGearItem[];
  sport: 'running' | 'cycling';
}) {
  const cycling = sport === 'cycling';
  const gear = items.filter(
    (g) =>
      (g.sport ||
        (/bike|bicycle/i.test(g.type)
          ? 'cycling'
          : /shoe/i.test(g.type)
            ? 'running'
            : null)) === sport,
  );
  const storageKey = 'mydaily.gearPreferences.' + sport;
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
  useEffect(() => subscribeStorage(keys => { if (keys.includes(storageKey)) setRetry(value => value + 1); }), [storageKey]);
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
      Alert.alert('装备设置保存失败', '请重试。');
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
  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons
          name={cycling ? 'bicycle' : 'footsteps'}
          size={18}
          color="#EC4899"
        />
        <Text style={styles.cardTitle}>
          {cycling ? '自行车与装备寿命追踪' : '跑鞋与装备寿命追踪'}
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={!preferences || saving}
          onPress={editing ? finishEdit : beginEdit}
          hitSlop={8}
        >
          <Text
            style={{
              color: '#0369A1',
              fontSize: 13,
              fontWeight: '600',
              opacity: preferences && !saving ? 1 : 0.4,
            }}
          >
            {saving ? '保存中…' : editing ? '完成' : '管理装备'}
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
          return (
            <View
              key={g.uuid || String(i)}
              style={{ gap: 6, marginTop: i > 0 ? 12 : 0 }}
            >
              {editing && (
                <View style={styles.legendRow}>
                  <Pressable
                    accessibilityRole="switch"
                    accessibilityLabel={g.name + '显示设置'}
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
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 7,
                      flex: 1,
                      paddingVertical: 6,
                    }}
                  >
                    <Ionicons
                      name={
                        draft.hidden.includes(g.uuid)
                          ? 'ellipse-outline'
                          : 'checkmark-circle'
                      }
                      size={24}
                      color="#059669"
                    />
                    <Text style={styles.gearNameTxt}>
                      {draft.hidden.includes(g.uuid) ? '隐藏' : '显示'}
                    </Text>
                  </Pressable>
                  {[-1, 1].map((direction) => (
                    <Pressable
                      key={direction}
                      accessibilityRole="button"
                      accessibilityLabel={
                        (direction < 0 ? '上移' : '下移') + g.name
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
                        name={direction < 0 ? 'arrow-up' : 'arrow-down'}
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
                    flexDirection: 'row',
                    alignItems: 'center',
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
                      name={cycling ? 'bicycle' : 'footsteps'}
                      size={26}
                      color="#71717A"
                    />
                  )}
                  <Text style={[styles.gearNameTxt, { flexShrink: 1 }]}>
                    {g.name}
                  </Text>
                </View>
                <Text
                  style={[styles.gearKmTxt, nearLimit && { color: '#D97706' }]}
                >
                  {g.distance_km} / {g.max_km ?? '--'} km ({pct}%)
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${pct}%`,
                      backgroundColor:
                        g.dominant_color || (cycling ? '#059669' : '#EC4899'),
                    },
                  ]}
                />
              </View>
              <Text style={styles.footnote}>
                已陪伴你完成 {g.activities_count} 次训练
                {nearLimit
                  ? cycling
                    ? ' · 装备里程已达 80%，留意保养与零件磨损'
                    : ' · 里程已超 80%，留意中底缓震衰减保护膝盖'
                  : ''}
              </Text>
            </View>
          );
        })}
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#18181B',
    flex: 1,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  gearNameTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#18181B',
  },
  gearKmTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#52525B',
  },
  progressTrack: {
    height: 9,
    backgroundColor: '#F4F4F5',
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 5,
  },
  footnote: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 2,
    lineHeight: 17,
  },
});
