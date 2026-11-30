import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { GarminGearItem } from '../types';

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
  return (
    <>
      {' '}
      {gear && gear.length > 0 && (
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
          </View>
          {gear.map((g, i) => {
            const pct = g.percent_used ?? 0;
            const nearLimit = pct >= 80;
            return (
              <View
                key={g.uuid || String(i)}
                style={{ gap: 6, marginTop: i > 0 ? 12 : 0 }}
              >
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
                    style={[
                      styles.gearKmTxt,
                      nearLimit && { color: '#D97706' },
                    ]}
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
      )}
    </>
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
