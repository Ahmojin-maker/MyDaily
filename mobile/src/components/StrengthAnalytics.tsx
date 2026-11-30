import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { GarminStrengthHubData, StrengthWorkout } from '../types';
const groups = [
  '胸部',
  '背部',
  '臀腿',
  '肩部',
  '手臂',
  '核心',
  '小腿',
  '未分类',
];
const fmt = (n: number) => Math.round(n).toLocaleString();
function tint(value: number, peak: number) {
  if (!value) return '#EEF1F3';
  const ratio = value / Math.max(peak, value);
  return `rgb(${Math.round(195 - 180 * ratio)},${Math.round(230 - 110 * ratio)},${Math.round(250 - 25 * ratio)})`;
}
function Body({
  back,
  values,
}: {
  back: boolean;
  values: Record<string, number>;
}) {
  const peak = Math.max(1, ...Object.values(values));
  const color = (name: string) => tint(values[name] || 0, peak);
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={s.hint}>{back ? '背面' : '正面'}</Text>
      <Svg width={130} height={245} viewBox="0 0 130 245">
        <Circle cx={65} cy={20} r={13} fill="#CDD3D7" />
        <Path
          d="M56 34 L74 34 L78 43 L96 51 L103 87 L115 124 L107 128 L93 99 L86 77 L83 120 L91 155 L85 205 L88 230 L72 230 L70 202 L65 163 L60 202 L58 230 L42 230 L45 205 L39 155 L47 120 L44 77 L37 99 L23 128 L15 124 L27 87 L34 51 L52 43 Z"
          fill="#EEF1F3"
          stroke="#CDD3D7"
          strokeWidth={1.5}
        />
        <Path
          d="M35 53 L48 47 L48 63 L32 70 Z M82 47 L95 53 L98 70 L82 63 Z"
          fill={color('肩部')}
        />
        <Path
          d="M32 73 L43 68 L39 96 L28 105 L23 99 Z M87 68 L98 73 L107 99 L102 105 L91 96 Z"
          fill={color('手臂')}
        />
        {back ? (
          <>
            <Path
              d="M50 48 L65 53 L80 48 L82 87 L65 107 L48 87 Z"
              fill={color('背部')}
            />
            <Path
              d="M48 113 L64 114 L63 135 L46 135 Z M66 114 L82 113 L84 135 L67 135 Z"
              fill={color('臀腿')}
            />
          </>
        ) : (
          <>
            <Path
              d="M49 49 L63 55 L63 76 L47 71 Z M67 55 L81 49 L83 71 L67 76 Z"
              fill={color('胸部')}
            />
            <Path
              d="M49 79 L63 82 L63 118 L52 112 Z M67 82 L81 79 L78 112 L67 118 Z"
              fill={color('核心')}
            />
          </>
        )}
        <Path
          d="M46 139 L61 139 L59 174 L47 183 L43 156 Z M69 139 L84 139 L87 156 L83 183 L71 174 Z"
          fill={color('臀腿')}
        />
        <Path
          d="M47 187 L58 181 L55 208 L47 212 Z M72 181 L83 187 L83 212 L75 208 Z"
          fill={color('小腿')}
        />
      </Svg>
    </View>
  );
}
export function StrengthOverview({
  data,
  month,
  onSelectMonth,
}: {
  data: GarminStrengthHubData;
  month: string;
  onSelectMonth: (month: string) => void;
}) {
  const [width, setWidth] = useState(0);
  const selected = data.months.find((m) => m.month === month) || data.months[0];
  const [year, num] = month.split('-').map(Number);
  const days = new Date(year, num, 0).getDate();
  const offset = (new Date(year, num - 1, 1).getDay() + 6) % 7;
  const workouts = selected?.workouts || [];
  const daily: Record<
    number,
    { volume: number; count: number; missing: number }
  > = {};
  for (const w of workouts) {
    const d = Number(w.date.slice(8));
    const value = daily[d] || { volume: 0, count: 0, missing: 0 };
    value.volume += w.volume_kg || 0;
    value.count++;
    if (w.volume_kg == null) value.missing++;
    daily[d] = value;
  }
  const peak = Math.max(1, ...Object.values(daily).map((v) => v.volume));
  const week = data.week_days || [];
  const maxMinutes = Math.max(1, ...week.map((d) => d.minutes));
  const size = Math.max(0, Math.floor((width - 18) / 7));
  return (
    <View style={s.card}>
      <Text style={s.title}>本周锻炼时长</Text>
      <View
        style={{
          flexDirection: 'row',
          height: 100,
          gap: 8,
          alignItems: 'flex-end',
        }}
      >
        {week.map((d, i) => (
          <View key={d.date} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <Text style={s.hint}>{Math.round(d.minutes)}</Text>
            <View
              style={{
                height: Math.max(2, (d.minutes / maxMinutes) * 58),
                width: '75%',
                backgroundColor: '#38BDF8',
                borderRadius: 3,
              }}
            />
            <Text style={s.hint}>{'一二三四五六日'[i]}</Text>
          </View>
        ))}
      </View>
      <Pressable
        onPress={() => onSelectMonth(month)}
        accessibilityRole="button"
      >
        <Text style={s.title}>{month} 回顾 ›</Text>
      </Pressable>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}
      >
        {size > 0 &&
          Array.from({ length: offset + days }, (_, i) => {
            const day = i - offset + 1;
            const d = daily[day];
            return (
              <Pressable
                disabled={day < 1}
                onPress={() => onSelectMonth(month)}
                key={i}
                accessibilityLabel={
                  day < 1
                    ? ''
                    : `${month}-${day}，训练容量${d?.volume || 0}公斤次`
                }
                style={{
                  width: size,
                  height: size,
                  borderRadius: 5,
                  backgroundColor:
                    day < 1 ? 'transparent' : tint(d?.volume || 0, peak),
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderWidth: d?.count ? 1 : 0,
                  borderColor: '#7DB9DD',
                }}
              >
                <Text style={{ fontSize: 11, color: '#234355' }}>
                  {day > 0 ? day : ''}
                </Text>
                {!!d?.missing && <Text style={{ fontSize: 9 }}>?</Text>}
              </Pressable>
            );
          })}
      </View>
      <Text style={s.hint}>
        容量 = 重量 × 次数（kg·次）。颜色越深容量越大；边框表示有训练，?
        表示有缺失的组明细。无负重组按 0 计容量。
      </Text>
    </View>
  );
}

export function MuscleDistribution({ data }: { data: GarminStrengthHubData }) {
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
  const [offset, setOffset] = useState(0);
  const today = new Date();
  let start: Date, end: Date;
  if (period === 'week') {
    start = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - ((today.getDay() + 6) % 7) + offset * 7,
    );
    end = new Date(start);
    end.setDate(end.getDate() + 7);
  } else if (period === 'month') {
    start = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  } else {
    start = new Date(today.getFullYear() + offset, 0, 1);
    end = new Date(today.getFullYear() + offset + 1, 0, 1);
  }
  const iso = (d: Date) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
  const last = new Date(end);
  last.setDate(last.getDate() - 1);
  const workouts: StrengthWorkout[] = data.months
    .flatMap((m) => m.workouts)
    .filter((w) => w.date >= iso(start) && w.date < iso(end));
  const counts: Record<string, number> = {};
  for (const w of workouts)
    for (const [g, n] of Object.entries(w.muscle_sets || {}))
      counts[g] = (counts[g] || 0) + n;
  const peak = Math.max(1, ...Object.values(counts));
  return (
    <View style={s.card}>
      <Text style={s.title}>肌群训练分布</Text>
      <View style={s.row}>
        {(['week', 'month', 'year'] as const).map((p) => (
          <Pressable
            key={p}
            onPress={() => {
              setPeriod(p);
              setOffset(0);
            }}
            style={[
              s.pill,
              { backgroundColor: period === p ? '#D6EDFF' : '#F4F4F5' },
            ]}
          >
            <Text>{p === 'week' ? '周' : p === 'month' ? '月' : '年'}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.row}>
        <Pressable onPress={() => setOffset((n) => n - 1)}>
          <Text>‹ 上一期</Text>
        </Pressable>
        <Text style={[s.hint, { flex: 1, textAlign: 'center' }]}>
          {iso(start)} — {iso(last)}
        </Text>
        <Pressable
          disabled={offset >= 0}
          onPress={() => setOffset((n) => n + 1)}
        >
          <Text style={{ opacity: offset >= 0 ? 0.3 : 1 }}>下一期 ›</Text>
        </Pressable>
      </View>
      <Text style={s.hint}>
        {workouts.length} 次训练 ·{' '}
        {Math.round(
          workouts.reduce((n, w) => n + (w.duration_seconds || 0), 0) / 60,
        )}{' '}
        分钟 · {fmt(workouts.reduce((n, w) => n + (w.calories || 0), 0))} kcal ·
        容量 {fmt(workouts.reduce((n, w) => n + (w.volume_kg || 0), 0))} kg·次
      </Text>
      <View style={s.row}>
        <Body back={false} values={counts} />
        <Body back values={counts} />
      </View>
      <Text style={s.hint}>
        按佳明 ACTIVE
        有效组统计，肌群按动作类别映射，可能包含热身组；未知动作计入未分类。人体图仅表示肌群分布。
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {groups.map((g) => (
          <View
            key={g}
            style={{
              width: '30%',
              backgroundColor: '#F4F7FA',
              borderRadius: 12,
              padding: 10,
              gap: 6,
            }}
          >
            <Text>{g}</Text>
            <Text style={s.hint}>{counts[g] || 0} 组</Text>
            <View
              style={{ height: 4, backgroundColor: '#E7EBEF', borderRadius: 2 }}
            >
              <View
                style={{
                  height: 4,
                  width: `${((counts[g] || 0) / peak) * 100}%`,
                  backgroundColor: '#1689EE',
                  borderRadius: 2,
                }}
              />
            </View>
          </View>
        ))}
      </View>
      {workouts.some((w) => w.sets_available === false) && (
        <Text style={s.hint}>
          本期部分训练没有可用组明细，肌群与容量为已读取部分。
        </Text>
      )}
    </View>
  );
}

export function StrengthRecords({
  data,
  onOpen,
}: {
  data: GarminStrengthHubData;
  onOpen: (id: string) => void;
}) {
  return (
    <View style={s.card}>
      <Text style={s.title}>各动作最大重量</Text>
      {!!data.sets_missing && (
        <Text style={s.hint}>
          {data.sets_missing} 场训练尚无可用组明细，纪录基于已读取数据。
        </Text>
      )}
      {!data.records?.length && (
        <Text style={s.hint}>暂无有明确重量的动作记录</Text>
      )}
      {data.records?.map((r) => (
        <Pressable
          accessibilityRole="button"
          key={r.id}
          onPress={() => onOpen(r.activity_id)}
          style={[
            s.row,
            {
              paddingVertical: 9,
              borderBottomWidth: 1,
              borderColor: '#F0F2F4',
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '600' }}>{r.name}</Text>
            <Text style={s.hint}>
              {r.date} · {r.reps} 次
            </Text>
          </View>
          <Text style={{ fontWeight: '700', color: '#0369A1' }}>
            {r.weight_kg} kg ›
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  card: { backgroundColor: 'white', borderRadius: 22, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { paddingHorizontal: 22, paddingVertical: 9, borderRadius: 10 },
  title: { fontSize: 17, fontWeight: '700', color: '#18181B' },
  hint: { fontSize: 12, lineHeight: 18, color: '#64748B' },
});
