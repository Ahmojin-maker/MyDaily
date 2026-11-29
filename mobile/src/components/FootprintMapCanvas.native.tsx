import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, type Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { fetchRunRoute } from '../services/api';
import type { FootprintMapCanvasProps } from './FootprintMapCanvas';

export const FootprintMapCanvas: React.FC<FootprintMapCanvasProps> = ({
  cities,
  selectedCity,
  onSelectCity,
}) => {
  const mapRef = useRef<MapView | null>(null);

  const city = cities.find(c => c.city === selectedCity);
  const [routes, setRoutes] = useState<Record<string, Awaited<ReturnType<typeof fetchRunRoute>>>>({});
  const [failed, setFailed] = useState(0);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let stopped = false;
    const ids = city?.run_ids || [];
    async function load() {
      setRoutes({});
      setFailed(0);
      for (let i = 0; i < ids.length && !stopped; i += 4) {
        const batch = ids.slice(i, i + 4);
        const results = await Promise.allSettled(batch.map(fetchRunRoute));
        if (stopped) return;
        const added: Record<string, Awaited<ReturnType<typeof fetchRunRoute>>> = {};
        results.forEach((r, j) => {
          if (r.status === 'fulfilled') added[batch[j]] = r.value;
          else setFailed(n => n + 1);
        });
        setRoutes(prev => ({ ...prev, ...added }));
      }
    }
    void load();
    return () => { stopped = true; };
  }, [city, attempt]);

  const overviewRegion: Region = useMemo(() => {
    if (!cities || cities.length === 0) {
      return {
        latitude: 25.0,
        longitude: 114.0,
        latitudeDelta: 12,
        longitudeDelta: 12,
      };
    }
    const lats = cities.map((c) => c.latitude);
    const lons = cities.map((c) => c.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    return {
      latitude: (minLat + maxLat) / 2,
      longitude: (minLon + maxLon) / 2,
      latitudeDelta: Math.max(1.2, (maxLat - minLat) * 1.65),
      longitudeDelta: Math.max(1.2, (maxLon - minLon) * 1.65),
    };
  }, [cities]);

  useEffect(() => {
    if (!selectedCity || !mapRef.current) return;
    const target = cities.find((c) => c.city === selectedCity);
    if (target) {
      mapRef.current.animateToRegion(
        {
          latitude: target.latitude,
          longitude: target.longitude,
          latitudeDelta: 0.45,
          longitudeDelta: 0.45,
        },
        480
      );
    }
  }, [selectedCity, cities]);

  const handleResetOverview = () => {
    mapRef.current?.animateToRegion(overviewRegion, 480);
  };

  return (
    <View style={styles.wrap}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={overviewRegion}
        userInterfaceStyle="dark"
        showsCompass={false}
        pitchEnabled={false}
        rotateEnabled={false}
      >
        {Object.entries(routes).map(([id, coordinates]) => coordinates.length > 1 && (
          <Polyline key={id} coordinates={coordinates} strokeColor="#20C997" strokeWidth={3} />
        ))}
        {cities.map((c) => {
          const active = selectedCity === c.city;
          return (
            <Marker
              key={c.city}
              coordinate={{ latitude: c.latitude, longitude: c.longitude }}
              onPress={() => onSelectCity(c)}
              tracksViewChanges={false}
            >
              <View style={styles.markerContainer}>
                <View
                  style={[
                    styles.routeBubble,
                    active && styles.routeBubbleActive,
                  ]}
                >
                  <Text style={styles.routeBubbleTxt}>
                    {c.runs_count}条路线
                  </Text>
                </View>
                <View
                  style={[
                    styles.cityDot,
                    active && styles.cityDotActive,
                  ]}
                />
              </View>
            </Marker>
          );
        })}
      </MapView>

      <Pressable disabled={!failed} onPress={() => setAttempt(n => n + 1)} style={{position:'absolute', left:12, bottom:14, backgroundColor:'#17232D', padding:8, borderRadius:8}}>
        <Text style={styles.routeBubbleTxt}>{city ? `已读取 ${Object.keys(routes).length}/${city.run_ids?.length ?? 0} 条 · ${city.city}` : '点选城市查看叠加轨迹'}{failed ? ' · 点击重试' : ''}</Text>
      </Pressable>
      {/* Reset full-country overview button (matching Sigma bottom-right map button) */}
      <Pressable style={styles.locateBtn} onPress={handleResetOverview}>
        <Ionicons name="locate-outline" size={20} color="#E2E8F0" />
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: '#12161F',
  },
  map: {
    width: '100%',
    height: '100%',
  },
  markerContainer: {
    alignItems: 'center',
  },
  routeBubble: {
    backgroundColor: 'rgba(28, 33, 43, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.45)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
  },
  routeBubbleActive: {
    backgroundColor: '#065F46',
    borderColor: '#34D399',
  },
  routeBubbleTxt: {
    color: '#F8FAFC',
    fontSize: 11.5,
    fontWeight: '700',
  },
  cityDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#10B981',
    borderWidth: 1.8,
    borderColor: '#FFFFFF',
    marginTop: 3,
  },
  cityDotActive: {
    backgroundColor: '#34D399',
    transform: [{ scale: 1.2 }],
  },
  locateBtn: {
    position: 'absolute',
    right: 16,
    bottom: 34,
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(30, 35, 45, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
