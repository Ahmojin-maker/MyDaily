import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import type { RunningCityFootprint } from '../types';

export interface FootprintMapCanvasProps {
  cities: RunningCityFootprint[];
  selectedCity: string | null;
  onSelectCity: (city: RunningCityFootprint) => void;
}

export const FootprintMapCanvas: React.FC<FootprintMapCanvasProps> = ({
  cities,
  selectedCity,
  onSelectCity,
}) => {
  if (!cities || cities.length === 0) {
    return (
      <View style={styles.fallbackWrap}>
        <Text style={styles.hint}>暂无户外 GPS 跑步城市足迹</Text>
      </View>
    );
  }

  const lats = cities.map((c) => c.latitude);
  const lons = cities.map((c) => c.longitude);
  const minLat = Math.min(...lats) - 1.2;
  const maxLat = Math.max(...lats) + 1.2;
  const minLon = Math.min(...lons) - 1.5;
  const maxLon = Math.max(...lons) + 1.5;

  const W = 380;
  const H = 260;
  const toXY = (lat: number, lon: number) => ({
    x: 34 + ((lon - minLon) / Math.max(0.5, maxLon - minLon)) * (W - 68),
    y: H - 34 - ((lat - minLat) / Math.max(0.5, maxLat - minLat)) * (H - 68),
  });

  return (
    <View style={styles.fallbackWrap}>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        {[0.25, 0.5, 0.75].map((r, i) => (
          <Line
            key={i}
            x1={0}
            y1={H * r}
            x2={W}
            y2={H * r}
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={1}
          />
        ))}
        {cities.map((c) => {
          const pt = toXY(c.latitude, c.longitude);
          const active = selectedCity === c.city;
          return (
            <React.Fragment key={c.city}>
              <Circle
                cx={pt.x}
                cy={pt.y}
                r={active ? 18 : 12}
                fill={active ? 'rgba(16,185,129,0.32)' : 'rgba(16,185,129,0.18)'}
              />
              <Circle
                cx={pt.x}
                cy={pt.y}
                r={active ? 6 : 4.5}
                fill="#10B981"
                stroke="#FFFFFF"
                strokeWidth={1.5}
              />
            </React.Fragment>
          );
        })}
      </Svg>
      <View style={styles.cityQuickRow}>
        {cities.slice(0, 5).map((c) => (
          <Pressable
            key={c.city}
            style={[
              styles.pill,
              selectedCity === c.city && styles.pillActive,
            ]}
            onPress={() => onSelectCity(c)}
          >
            <Text style={styles.pillTxt}>
              {c.city} · {c.runs_count}条路线
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  fallbackWrap: {
    flex: 1,
    backgroundColor: '#121820',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: {
    color: '#94A3B8',
    fontSize: 13,
  },
  cityQuickRow: {
    position: 'absolute',
    bottom: 34,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  pill: {
    backgroundColor: 'rgba(24,27,34,0.88)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.35)',
  },
  pillActive: {
    backgroundColor: '#065F46',
    borderColor: '#34D399',
  },
  pillTxt: {
    color: '#F8FAFC',
    fontSize: 11.5,
    fontWeight: '700',
  },
});
