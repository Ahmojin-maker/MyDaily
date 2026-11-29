import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert, Image, Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import type { GarminRunningHubData, RunningMonthSummary } from '../types';
import { RunningFootprintModal } from './RunningFootprintModal';
import { SpringPressable } from './SpringPressable';

interface Props {
  hub: GarminRunningHubData | null;
  loading: boolean;
  onOpenWorkoutDetail: (activityId: string) => void;
  onRefresh?: () => void;
}

function heatCellColor(km: number, peak: number): string {
  if (km <= 0) return '#262C36';
  const ratio = km / Math.max(peak, km);
  return `rgb(${Math.round(180 - 174 * ratio)}, ${Math.round(246 - 119 * ratio)}, ${Math.round(215 - 125 * ratio)})`;
}

export const RunningHubView: React.FC<Props> = ({
  hub,
  loading,
  onOpenWorkoutDetail,
}) => {
  const [gridWidth, setGridWidth] = useState(0);
  const cellSize = Math.max(0, Math.floor((gridWidth - 6 * 3) / 7));
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(0);
  const [footprintOpen, setFootprintOpen] = useState<boolean>(false);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  useEffect(() => {
    AsyncStorage.getItem('runnerAvatar').then(setAvatar).catch(() => {});
  }, []);
  async function pickAvatar() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({mediaTypes: ['images'], allowsEditing: true, aspect: [1,1], quality: 0.45, base64: true});
      if (result.canceled) return;
      const asset = result.assets[0];
      const uri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      await AsyncStorage.setItem('runnerAvatar', uri);
      setAvatar(uri);
    } catch {
      Alert.alert('头像保存失败', '请重新选择一张较小的照片');
    }
  }

  const months = hub?.months || [];
  const safeIdx = Math.min(selectedMonthIdx, Math.max(0, months.length - 1));
  const activeMonth: RunningMonthSummary | null = months[safeIdx] || null;

  // Build 7-column calendar cells for activeMonth (Mon..Sun aligned)
  const calendarCells = useMemo(() => {
    if (!activeMonth) return [];
    const cells: Array<{ key: string; empty: boolean; km: number; day?: number }> = [];
    for (let i = 0; i < activeMonth.first_weekday; i++) {
      cells.push({ key: `pad-${i}`, empty: true, km: 0 });
    }
    for (let d = 1; d <= activeMonth.days_in_month; d++) {
      const info = activeMonth.daily_map[String(d)];
      cells.push({
        key: `day-${d}`,
        empty: false,
        day: d,
        km: info?.km || 0,
      });
    }
    return cells;
  }, [activeMonth]);

  const peakDayKm = Math.max(0, ...calendarCells.map(day => day.km));

  // Recent 6 months trend bars (chronological left -> right)
  const recentSixMonths = useMemo(() => {
    return months.slice(0, 6).reverse();
  }, [months]);

  const maxSixMonthKm = useMemo(() => {
    return Math.max(10, ...recentSixMonths.map((m) => m.total_km));
  }, [recentSixMonths]);

  if (loading && !hub) {
    return (
      <View style={styles.loadingCard}>
        <ActivityIndicator size="large" color="#10B981" />
        <Text style={styles.loadingTitle}>正在汇总佳明生涯跑步与点亮城市...</Text>
        <Text style={styles.loadingSub}>首次同步全量历史记录约需数秒，完成后将永久秒开</Text>
      </View>
    );
  }

  if (!hub) {
    return (
      <View style={styles.loadingCard}>
        <Ionicons name="footsteps-outline" size={36} color="#A1A1AA" />
        <Text style={styles.loadingTitle}>暂未获取到佳明跑步汇总</Text>
        <Text style={styles.loadingSub}>请下拉刷新或检查右上角云端服务连接</Text>
      </View>
    );
  }

  const { profile, this_week, footprint } = hub;
  const maxWeekDayKm = Math.max(8, ...this_week.days.map((d) => d.km));

  if (reviewOpen) return (
<View style={styles.monthSectionCard}>
        <View style={styles.monthHeaderRow}>
          <Pressable onPress={() => setReviewOpen(false)}><Text style={styles.sectionTitle}>‹ 返回跑步</Text></Pressable>
          <Text style={styles.sectionHint}>{activeMonth?.year} 年 {activeMonth?.month_num} 月回顾</Text>
        </View>

        {/* Horizontal Month Selector Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.monthPillsScroll}
        >
          {months.map((m, idx) => {
            const active = idx === safeIdx;
            return (
              <SpringPressable
                key={m.month}
                style={[styles.monthPill, active && styles.monthPillActive]}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSelectedMonthIdx(idx);
                }}
              >
                <Text
                  style={[
                    styles.monthPillTxt,
                    active && styles.monthPillTxtActive,
                  ]}
                >
                  {m.year}.{String(m.month_num).padStart(2, '0')}
                </Text>
              </SpringPressable>
            );
          })}
        </ScrollView>

        {/* Recent 6 Months Volume Trend Strip */}
        {recentSixMonths.length > 1 && (
          <View style={styles.trendBox}>
            {recentSixMonths.map((m) => {
              const isCur = activeMonth?.month === m.month;
              const pct = Math.max(8, Math.round((m.total_km / maxSixMonthKm) * 100));
              return (
                <SpringPressable
                  key={m.month}
                  style={styles.trendCol}
                  onPress={() => {
                    const idx = months.findIndex((x) => x.month === m.month);
                    if (idx >= 0) {
                      Haptics.selectionAsync().catch(() => {});
                      setSelectedMonthIdx(idx);
                    }
                  }}
                >
                  <Text
                    style={[
                      styles.trendValTxt,
                      isCur && { color: '#059669', fontWeight: '800' },
                    ]}
                  >
                    {Math.round(m.total_km)}k
                  </Text>
                  <View style={styles.trendBarBg}>
                    <View
                      style={[
                        styles.trendBarFill,
                        {
                          height: `${pct}%`,
                          backgroundColor: isCur ? '#10B981' : '#CBD5E1',
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.trendMonthLbl,
                      isCur && { color: '#18181B', fontWeight: '700' },
                    ]}
                  >
                    {m.month_num}月
                  </Text>
                </SpringPressable>
              );
            })}
          </View>
        )}

        {/* Active Month Key Stats Grid */}
        {activeMonth && (
          <View style={styles.monthSummaryGrid}>
            <View style={styles.mStatBox}>
              <Text style={[styles.mStatVal, { color: '#059669' }]}>
                {activeMonth.total_km.toFixed(1)}
              </Text>
              <Text style={styles.mStatLbl}>月跑量 (km)</Text>
            </View>
            <View style={styles.mStatBox}>
              <Text style={styles.mStatVal}>{activeMonth.avg_pace}</Text>
              <Text style={styles.mStatLbl}>月均配速</Text>
            </View>
            <View style={styles.mStatBox}>
              <Text style={styles.mStatVal}>{activeMonth.duration_text}</Text>
              <Text style={styles.mStatLbl}>累计用时</Text>
            </View>
            <View style={styles.mStatBox}>
              <Text style={styles.mStatVal}>{activeMonth.longest_km}</Text>
              <Text style={styles.mStatLbl}>最长单次 (km)</Text>
            </View>
          </View>
        )}

        {/* Active Month Detailed Runs List */}
        {activeMonth && activeMonth.runs.length === 0 ? (
          <View style={styles.emptyMonthBox}>
            <Text style={styles.emptyMonthTxt}>该月暂无跑步记录</Text>
          </View>
        ) : (
          <View style={styles.runListWrap}>
            {activeMonth?.runs.map((r, idx) => (
              <SpringPressable
                key={r.id || String(idx)}
                style={[styles.runItemRow, idx > 0 && styles.runItemBorder]}
                scaleDown={0.985}
                onPress={() => {
                  if (r.id) {
                    Haptics.selectionAsync().catch(() => {});
                    onOpenWorkoutDetail(r.id);
                  }
                }}
              >
                <View style={styles.runIconBadge}>
                  <Ionicons name="walk" size={18} color="#059669" />
                </View>

                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.runTitleLine}>
                    <Text style={styles.runNameTxt} numberOfLines={1}>
                      {r.name}
                    </Text>
                    {!!r.city && (
                      <View style={styles.cityTagPill}>
                        <Text style={styles.cityTagTxt}>{r.city}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.runMetaTxt}>
                    {r.date.slice(5)} {r.start_time} · {r.pace_text || r.duration_text}
                    {r.avg_hr ? ` · 均心 ${r.avg_hr}` : ''}
                    {r.calories ? ` · ${r.calories}千卡` : ''}
                  </Text>
                </View>

                <View style={styles.runRightBox}>
                  <Text style={styles.runDistBig}>{r.distance_km ?? 0}</Text>
                  <Text style={styles.runDistUnit}>公里</Text>
                </View>
                <Ionicons name="chevron-forward" size={15} color="#CBD5E1" />
              </SpringPressable>
            ))}
          </View>
        )}
      </View>
  );

  return (
    <View style={styles.container}>
      {/* 1. Sigma-Style Dark Athlete Lifetime Profile Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroProfileRow}>
          <Pressable accessibilityLabel="更换跑步头像" onPress={pickAvatar} style={styles.runnerAvatar}>
            {avatar ? <Image source={{uri: avatar}} style={{width:44,height:44,borderRadius:22}} /> : <Ionicons name="camera-outline" size={20} color="#34D399" />}
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.runnerName}>{profile.runner_name}</Text>
            <View style={styles.tagRow}>
              <View style={styles.runnerTag}>
                <Text style={styles.runnerTagTxt}>🏃 累计 {profile.total_runs} 次开跑</Text>
              </View>
              <View style={styles.runnerTag}>
                <Text style={styles.runnerTagTxt}>🌏 跨越 {profile.years_span} 年</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.lifetimeRow}>
          <View style={styles.lifetimeCol}>
            <Text style={styles.lifetimeVal}>{profile.total_km.toFixed(1)}</Text>
            <Text style={styles.lifetimeLbl}>总里程 (公里)</Text>
          </View>
          <View style={styles.lifetimeDivider} />
          <View style={styles.lifetimeCol}>
            <Text style={styles.lifetimeVal}>{profile.total_hours.toFixed(1)}</Text>
            <Text style={styles.lifetimeLbl}>总时长 (时)</Text>
          </View>
          <View style={styles.lifetimeDivider} />
          <SpringPressable
            style={styles.lifetimeCol}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setFootprintOpen(true);
            }}
          >
            <Text style={[styles.lifetimeVal, { color: '#34D399' }]}>
              {profile.cities_count}
            </Text>
            <Text style={styles.lifetimeLbl}>跑过城市 (个) ›</Text>
          </SpringPressable>
        </View>
      </View>

      {/* 2. Sigma Side-by-Side Bento: 本周运动 + X月回顾 热力矩阵 */}
      <View style={styles.bentoPairRow}>
        {/* Left: 本周运动 Bar Chart */}
        <View style={styles.darkBentoCard}>
          <View style={styles.bentoHeader}>
            <Text style={styles.bentoTitle}>本周运动</Text>
            <Text style={styles.bentoCyanVal}>
              {this_week.total_km.toFixed(1)}
              <Text style={styles.bentoUnitCyan}> 公里</Text>
            </Text>
          </View>

          <View style={styles.weekChartArea}>
            {/* Subtle dashed reference lines */}
            <View style={[styles.dashedGridLine, { top: '18%' }]} />
            <View style={[styles.dashedGridLine, { top: '52%' }]} />
            <View style={[styles.dashedGridLine, { top: '85%' }]} />

            <View style={styles.barsRow}>
              {this_week.days.map((d) => {
                const heightPct = d.km > 0 ? Math.max(12, (d.km / maxWeekDayKm) * 100) : 0;
                return (
                  <View key={d.date} style={styles.barCol}>
                    <View style={styles.barTrack}>
                      {d.km > 0 && (
                        <View style={[styles.barFill, { height: `${heightPct}%` }]}>
                          <View style={styles.barTopCap} />
                        </View>
                      )}
                    </View>
                    <Text
                      style={[
                        styles.barDayLbl,
                        d.is_today && { color: '#38BDF8', fontWeight: '800' },
                      ]}
                    >
                      {d.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* Right: X月回顾 Calendar Heatmap */}
        <Pressable accessibilityLabel="打开月度跑步回顾" onPress={() => setReviewOpen(true)} style={styles.darkBentoCard}>
          <View style={styles.bentoHeader}>
            <Text style={styles.bentoTitle}>
              {activeMonth ? `${activeMonth.month_num}月回顾` : '本月回顾'}
            </Text>
            <Text style={styles.bentoGreenVal}>
              {activeMonth?.runs_count ?? 0}
              <Text style={styles.bentoUnitGreen}> 次</Text>
            </Text>
          </View>

          <View style={styles.heatmapGrid} onLayout={e => setGridWidth(e.nativeEvent.layout.width)}>
            {cellSize > 0 && calendarCells.map((cell) => (
              <View
                key={cell.key}
                style={[
                  styles.heatCell,
                  { width: cellSize, height: cellSize },
                  cell.empty
                    ? { backgroundColor: 'transparent' }
                    : { backgroundColor: heatCellColor(cell.km, peakDayKm) },
                ]}
              />
            ))}
          </View>
        </Pressable>
      </View>

      {/* 3. Sigma "地图日记 · 已跑过地区" Entry Card */}
      <SpringPressable
        style={styles.mapDiaryCard}
        scaleDown={0.982}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          setFootprintOpen(true);
        }}
      >
        {/* Decorative topographic route lines + stamp */}
        <Svg
          pointerEvents="none"
          width="100%"
          height="100%"
          viewBox="0 0 360 120"
          style={StyleSheet.absoluteFill}
        >
          <Path
            d="M0,92 Q65,68 125,86 T245,74 T360,96"
            fill="none"
            stroke="rgba(56, 189, 248, 0.14)"
            strokeWidth={2.2}
          />
          <Path
            d="M20,108 Q110,85 185,102 T340,78"
            fill="none"
            stroke="rgba(16, 185, 129, 0.16)"
            strokeWidth={1.6}
          />
        </Svg>

        <View style={styles.mapDiaryTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.mapDiaryTitle}>地图日记</Text>
            <Text style={styles.mapDiarySub}>
              你点亮了{' '}
              <Text style={styles.mapDiaryBigNum}>{profile.cities_count}</Text>{' '}
              个城市，去看看吧 ›
            </Text>
          </View>

          <View style={styles.unlockStamp}>
            <Svg width={74} height={46} viewBox="0 0 74 46">
              <Ellipse
                cx={37}
                cy={23}
                rx={34}
                ry={19}
                stroke="rgba(251, 191, 36, 0.42)"
                strokeWidth={1.2}
                fill="rgba(251, 191, 36, 0.05)"
              />
              <Circle
                cx={37}
                cy={23}
                r={15}
                stroke="rgba(251, 191, 36, 0.25)"
                strokeWidth={0.9}
                fill="none"
              />
            </Svg>
            <Text style={styles.unlockStampTxt}>足迹地图</Text>
          </View>
        </View>

        {footprint.cities.length > 0 && (
          <View style={styles.cityPreviewWrap}>
            {footprint.cities.slice(0, 6).map((c) => (
              <View key={c.city} style={styles.cityMiniChip}>
                <View style={styles.cityMiniDot} />
                <Text style={styles.cityMiniTxt}>
                  {c.city} {c.total_km}km
                </Text>
              </View>
            ))}
          </View>
        )}
      </SpringPressable>

      <View style={styles.monthSectionCard}>
        <Text style={styles.sectionTitle}>我的最佳成绩</Text>
        {hub.records?.length ? hub.records.map(r => (
          <SpringPressable key={r.label} style={styles.runItemRow} onPress={() => onOpenWorkoutDetail(r.activity_id)}>
            <Text style={[styles.runNameTxt,{flex:1}]}>{r.label}</Text>
            <Text style={styles.runDistBig}>{r.result}</Text>
            <Ionicons name="chevron-forward" size={16} color="#64748B" />
          </SpringPressable>
        )) : <Text style={styles.sectionHint}>暂无已同步的佳明个人纪录</Text>}
      </View>

      {/* Full-Screen Unlocked Cities Map Diary Modal */}
      <RunningFootprintModal
        visible={footprintOpen}
        onClose={() => setFootprintOpen(false)}
        hub={hub}
        onOpenWorkoutDetail={onOpenWorkoutDetail}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
    paddingBottom: 24,
  },
  loadingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 32,
    alignItems: 'center',
    gap: 10,
  },
  loadingTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#18181B',
  },
  loadingSub: {
    fontSize: 12.5,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 18,
  },
  heroCard: {
    backgroundColor: '#151922',
    borderRadius: 22,
    padding: 18,
    gap: 16,
  },
  heroProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  runnerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  runnerName: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  tagRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  runnerTag: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  runnerTagTxt: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '600',
  },
  lifetimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  lifetimeCol: {
    flex: 1,
    alignItems: 'center',
  },
  lifetimeDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  lifetimeVal: {
    fontSize: 23,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  lifetimeLbl: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 3,
  },
  bentoPairRow: {
    flexDirection: 'row',
    gap: 10,
  },
  darkBentoCard: {
    flex: 1,
    backgroundColor: '#171B24',
    borderRadius: 20,
    padding: 13,
    minHeight: 168,
    justifyContent: 'space-between',
  },
  bentoHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  bentoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F1F5F9',
  },
  bentoCyanVal: {
    fontSize: 17,
    fontWeight: '800',
    color: '#38BDF8',
  },
  bentoUnitCyan: {
    fontSize: 11,
    fontWeight: '600',
    color: '#38BDF8',
  },
  bentoGreenVal: {
    fontSize: 18,
    fontWeight: '800',
    color: '#22C55E',
  },
  bentoUnitGreen: {
    fontSize: 11,
    fontWeight: '600',
    color: '#22C55E',
  },
  weekChartArea: {
    height: 108,
    marginTop: 10,
    position: 'relative',
    justifyContent: 'flex-end',
  },
  dashedGridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.09)',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: '100%',
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  barTrack: {
    width: 14,
    flex: 1,
    justifyContent: 'flex-end',
    marginBottom: 5,
  },
  barFill: {
    width: '100%',
    backgroundColor: 'rgba(56, 189, 248, 0.28)',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    overflow: 'hidden',
  },
  barTopCap: {
    width: '100%',
    height: 2.5,
    backgroundColor: '#38BDF8',
  },
  barDayLbl: {
    fontSize: 10.5,
    color: '#64748B',
    fontWeight: '600',
  },
  heatmapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 3,
    marginTop: 10,
  },
  heatCell: {
    flexShrink: 0,
    borderRadius: 3.5,
  },
  mapDiaryCard: {
    backgroundColor: '#171B24',
    borderRadius: 20,
    padding: 16,
    overflow: 'hidden',
    position: 'relative',
    gap: 12,
  },
  mapDiaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mapDiaryTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  mapDiarySub: {
    fontSize: 13,
    color: '#CBD5E1',
    marginTop: 4,
  },
  mapDiaryBigNum: {
    fontSize: 22,
    fontWeight: '900',
    color: '#22C55E',
  },
  unlockStamp: {
    width: 74,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-10deg' }],
  },
  unlockStampTxt: {
    position: 'absolute',
    fontSize: 10,
    fontWeight: '800',
    color: 'rgba(251, 191, 36, 0.78)',
  },
  cityPreviewWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  cityMiniChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.07)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  cityMiniDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    backgroundColor: '#34D399',
  },
  cityMiniTxt: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
  },
  monthSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
    gap: 12,
  },
  monthHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#18181B',
  },
  sectionHint: {
    fontSize: 12,
    color: '#94A3B8',
  },
  monthPillsScroll: {
    gap: 7,
    paddingVertical: 2,
  },
  monthPill: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 14,
    backgroundColor: '#F4F4F5',
  },
  monthPillActive: {
    backgroundColor: '#151922',
  },
  monthPillTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#52525B',
  },
  monthPillTxtActive: {
    color: '#FFFFFF',
  },
  trendBox: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    height: 92,
  },
  trendCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    gap: 3,
  },
  trendValTxt: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  trendBarBg: {
    width: 16,
    flex: 1,
    justifyContent: 'flex-end',
  },
  trendBarFill: {
    width: '100%',
    borderRadius: 4,
  },
  trendMonthLbl: {
    fontSize: 10.5,
    color: '#71717A',
  },
  monthSummaryGrid: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 6,
  },
  mStatBox: {
    flex: 1,
    alignItems: 'center',
  },
  mStatVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#18181B',
  },
  mStatLbl: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 3,
  },
  emptyMonthBox: {
    paddingVertical: 18,
    alignItems: 'center',
  },
  emptyMonthTxt: {
    color: '#A1A1AA',
    fontSize: 13,
  },
  runListWrap: {
    marginTop: 2,
  },
  runItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    gap: 10,
  },
  runItemBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F1F5F9',
  },
  runIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  runTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  runNameTxt: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#18181B',
    flexShrink: 1,
  },
  cityTagPill: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  cityTagTxt: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#4F46E5',
  },
  runMetaTxt: {
    fontSize: 11.5,
    color: '#71717A',
  },
  runRightBox: {
    alignItems: 'flex-end',
    marginRight: 2,
  },
  runDistBig: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#059669',
  },
  runDistUnit: {
    fontSize: 10,
    color: '#94A3B8',
  },
});
