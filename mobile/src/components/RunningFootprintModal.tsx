import React, { useCallback, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  useWindowDimensions,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Ellipse, Line } from 'react-native-svg';
import type { GarminRunningHubData, RunningCityFootprint } from '../types';
import { FootprintMapCanvas } from './FootprintMapCanvas';
import { SpringPressable } from './SpringPressable';

interface Props {
  sportLabel?: string;
  visible: boolean;
  onClose: () => void;
  hub: GarminRunningHubData | null;
  onOpenWorkoutDetail: (activityId: string) => void;
}

const PostmarkWatermark: React.FC<{ stampMonth: string }> = ({ stampMonth }) => (
  <View pointerEvents="none" style={styles.postmarkWrap}>
    <Svg width={86} height={56} viewBox="0 0 86 56">
      <Ellipse
        cx={43}
        cy={28}
        rx={39}
        ry={23}
        stroke="rgba(255,255,255,0.08)"
        strokeWidth={1.3}
        fill="none"
      />
      <Circle
        cx={43}
        cy={28}
        r={18}
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={1}
        fill="none"
      />
      <Line
        x1={6}
        y1={28}
        x2={80}
        y2={28}
        stroke="rgba(255,255,255,0.07)"
        strokeWidth={1}
      />
    </Svg>
    <Text style={styles.postmarkDateTxt}>{stampMonth}</Text>
  </View>
);

export const RunningFootprintModal: React.FC<Props> = ({
  visible,
  sportLabel = '跑步',
  onClose,
  hub,
  onOpenWorkoutDetail,
}) => {
  const insets = useSafeAreaInsets();
  const [sortMode, setSortMode] = useState<'recent' | 'km'>('recent');
  const [selectedCityName, setSelectedCityName] = useState<string | null>(null);

  const { height } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
  const [collapsed, setCollapsed] = useState(false);
  const travel = Math.max(1, height * 0.57 + 22);
  const settle = useCallback((close: boolean) => {
    setCollapsed(close);
    Animated.timing(progress, {
      toValue: close ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false,
    }).start();
  }, [progress]);
  const drag = useMemo(() => {
    let dragStart = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 5 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => {
        progress.stopAnimation(value => { dragStart = value; });
      },
      onPanResponderMove: (_, g) => {
        progress.setValue(Math.min(1, Math.max(0, dragStart + g.dy / travel)));
      },
      onPanResponderRelease: (_, g) => {
        settle(Math.abs(g.dy) > 32 || Math.abs(g.vy) > 0.5 ? g.dy > 0 : collapsed);
      },
      onPanResponderTerminate: () => settle(collapsed),
    });
  }, [collapsed, progress, settle, travel]);
  const handle = (
    <View {...drag.panHandlers}>
      <Pressable accessibilityRole="button" accessibilityLabel={collapsed ? '展开城市列表' : '全屏显示地图'}
        onPress={() => settle(!collapsed)} style={styles.handle}>
        <View style={styles.grabber} />
      </Pressable>
    </View>
  );

  const cities = useMemo(() => hub?.footprint.cities || [], [hub]);

  const sortedCities = useMemo(() => {
    const arr = [...cities];
    if (sortMode === 'km') {
      arr.sort((a, b) => b.total_km - a.total_km);
    } else {
      arr.sort((a, b) => b.latest_date.localeCompare(a.latest_date) || b.total_km - a.total_km);
    }
    return arr;
  }, [cities, sortMode]);

  const activeCityObj: RunningCityFootprint | null = useMemo(
    () => cities.find((c) => c.city === selectedCityName) || null,
    [cities, selectedCityName]
  );

  const chinaCount = useMemo(
    () => cities.filter((c) => c.country === '中国').length,
    [cities]
  );

  const handleSelectCity = (c: RunningCityFootprint) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedCityName((prev) => (prev === c.city ? null : c.city));
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <StatusBar style="light" />

        <Animated.View style={[styles.mapSection, { height: progress.interpolate({
          inputRange: [0, 1], outputRange: [height * 0.43, height + 22],
        }) }]}>
          <FootprintMapCanvas
            cities={cities}
            selectedCity={selectedCityName}
            onSelectCity={handleSelectCity}
          />

          {/* Floating Transparent Top Bar */}
          <View
            style={[
              styles.floatingHeader,
              { top: Math.max(insets.top, Platform.OS === 'ios' ? 48 : 28) },
            ]}
          >
            <SpringPressable style={styles.backBtn} onPress={onClose}>
              <Ionicons name="chevron-back" size={22} color="#F8FAFC" />
            </SpringPressable>
            <Text style={styles.headerTitle}>地图日记</Text>
            <View style={{ width: 36 }} />
          </View>
        </Animated.View>
        <View style={styles.sheet}>
          {handle}

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[
              styles.sheetScroll,
              { paddingBottom: Math.max(insets.bottom, 18) + 26 },
            ]}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.hiTitle}>
              {hub?.footprint.headline || 'Hi, 跑者'}
            </Text>
            <Text style={styles.storyTxt}>
              {hub?.footprint.story_line_1 || ''}
            </Text>
            <Text style={[styles.storyTxt, { marginTop: 2 }]}>
              {hub?.footprint.story_line_2 || ''}
            </Text>

            {/* Segmented Tab Bar (中国 N / 累计跑量排序) */}
            <View style={styles.segmentWrap}>
              <SpringPressable
                style={[
                  styles.segmentItem,
                  sortMode === 'recent' && styles.segmentItemActive,
                ]}
                scaleDown={0.98}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSortMode('recent');
                }}
              >
                <Text
                  style={[
                    styles.segmentTxt,
                    sortMode === 'recent' && styles.segmentTxtActive,
                  ]}
                >
                  中国 {chinaCount || cities.length} · 按点亮时间
                </Text>
              </SpringPressable>

              <SpringPressable
                style={[
                  styles.segmentItem,
                  sortMode === 'km' && styles.segmentItemActive,
                ]}
                scaleDown={0.98}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSortMode('km');
                }}
              >
                <Text
                  style={[
                    styles.segmentTxt,
                    sortMode === 'km' && styles.segmentTxtActive,
                  ]}
                >
                  国家 {hub?.profile.countries_count || 1} · 按跑量排行
                </Text>
              </SpringPressable>
            </View>

            {/* Selected City Featured Runs Drawer */}
            {activeCityObj && activeCityObj.featured_runs.length > 0 && (
              <View style={styles.cityRunsDrawer}>
                <View style={styles.drawerHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name="location" size={16} color="#34D399" />
                    <Text style={styles.drawerTitle}>
                      {activeCityObj.city} · 代表{sportLabel}记录（点此看轨迹）
                    </Text>
                  </View>
                  <SpringPressable onPress={() => setSelectedCityName(null)}>
                    <Ionicons name="close-circle" size={20} color="#64748B" />
                  </SpringPressable>
                </View>

                {activeCityObj.featured_runs.slice(0, 4).map((r, i) => (
                  <SpringPressable
                    key={r.id || String(i)}
                    style={[styles.drawerRunRow, i > 0 && styles.drawerRunBorder]}
                    scaleDown={0.985}
                    onPress={() => {
                      if (r.id) {
                        onClose();
                        setTimeout(() => onOpenWorkoutDetail(r.id), 220);
                      }
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.drawerRunName} numberOfLines={1}>
                        {r.name}
                      </Text>
                      <Text style={styles.drawerRunMeta}>
                        {r.date} · {sportLabel === '骑行' ? r.duration_text : r.pace_text || r.duration_text}
                      </Text>
                    </View>
                    <Text style={styles.drawerRunKm}>{r.distance_km} km</Text>
                    <Ionicons name="chevron-forward" size={15} color="#64748B" />
                  </SpringPressable>
                ))}
              </View>
            )}

            {/* 2-Column Passport City Stamp Grid */}
            <View style={styles.cityGrid}>
              {sortedCities.map((c) => {
                const isSelected = selectedCityName === c.city;
                return (
                  <SpringPressable
                    key={c.city}
                    style={[
                      styles.cityCard,
                      isSelected && styles.cityCardSelected,
                    ]}
                    scaleDown={0.97}
                    onPress={() => handleSelectCity(c)}
                  >
                    <View style={styles.cityCardDashedInner}>
                      <PostmarkWatermark stampMonth={c.stamp_month} />

                      <View style={{ marginTop: 22 }}>
                        <Text style={styles.cityNameTxt} numberOfLines={1}>
                          {c.city}
                        </Text>
                      </View>

                      <View style={styles.cityBottomRow}>
                        <Text style={styles.cityRoutesTxt}>
                          <Text style={styles.cityRoutesHighlight}>
                            {c.runs_count}
                          </Text>{' '}
                          条路线
                        </Text>
                        <Text style={styles.cityKmTxt}>{c.total_km}KM</Text>
                      </View>
                    </View>
                  </SpringPressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
        {collapsed && <View style={[styles.restore, { bottom: Math.max(insets.bottom, 12) }]}>{handle}</View>}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#181A20',
  },
  mapSection: {
    flexShrink: 0,
    width: '100%',
    position: 'relative',
  },
  floatingHeader: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(24, 26, 32, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  sheet: {
    flex: 1,
    marginTop: -22,
    backgroundColor: '#181A20',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: 'hidden',
  },
  handle: { height: 44, alignItems: 'center', justifyContent: 'center' },
  restore: { position: 'absolute', alignSelf: 'center', width: 84, borderRadius: 22, backgroundColor: '#181A20' },
  grabber: {
    width: 38,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  sheetScroll: {
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  hiTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  storyTxt: {
    fontSize: 13.5,
    color: '#94A3B8',
    lineHeight: 20,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: '#20232B',
    borderRadius: 14,
    padding: 4,
    marginTop: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentItemActive: {
    backgroundColor: '#2C303B',
  },
  segmentTxt: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  segmentTxtActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  cityRunsDrawer: {
    backgroundColor: '#21252E',
    borderRadius: 16,
    padding: 13,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.3)',
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  drawerTitle: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  drawerRunRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  drawerRunBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  drawerRunName: {
    color: '#F8FAFC',
    fontSize: 13.5,
    fontWeight: '600',
  },
  drawerRunMeta: {
    color: '#94A3B8',
    fontSize: 11.5,
    marginTop: 2,
  },
  drawerRunKm: {
    color: '#34D399',
    fontSize: 13.5,
    fontWeight: '800',
  },
  cityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  cityCard: {
    width: '48.3%',
    backgroundColor: '#22252E',
    borderRadius: 16,
    padding: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  cityCardSelected: {
    borderColor: '#34D399',
    backgroundColor: '#252B34',
  },
  cityCardDashedInner: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.09)',
    paddingHorizontal: 12,
    paddingVertical: 12,
    position: 'relative',
    overflow: 'hidden',
    minHeight: 98,
    justifyContent: 'space-between',
  },
  postmarkWrap: {
    position: 'absolute',
    right: -6,
    top: -4,
    width: 86,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-14deg' }],
  },
  postmarkDateTxt: {
    position: 'absolute',
    color: 'rgba(255,255,255,0.14)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cityNameTxt: {
    color: '#FFFFFF',
    fontSize: 17.5,
    fontWeight: '800',
  },
  cityBottomRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  cityRoutesTxt: {
    fontSize: 11.5,
    color: '#94A3B8',
    fontWeight: '600',
  },
  cityRoutesHighlight: {
    color: '#FBBF24',
    fontWeight: '800',
    fontSize: 13,
  },
  cityKmTxt: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '700',
  },
});
