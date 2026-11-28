import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline as SvgPolyline } from 'react-native-svg';

export interface RouteMapProps {
  coordinates: Array<{ latitude: number; longitude: number }>;
  region: {
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
  } | null;
}

export const RouteMapCard: React.FC<RouteMapProps> = ({ coordinates }) => {
  if (!coordinates || coordinates.length < 2) return null;

  const lats = coordinates.map((c) => c.latitude);
  const lons = coordinates.map((c) => c.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);

  const w = 340;
  const h = 190;
  const pad = 22;
  const spanLat = Math.max(maxLat - minLat, 0.0005);
  const spanLon = Math.max(maxLon - minLon, 0.0005);

  const toXY = (lat: number, lon: number) => {
    const x = pad + ((lon - minLon) / spanLon) * (w - pad * 2);
    const y = h - pad - ((lat - minLat) / spanLat) * (h - pad * 2);
    return { x, y };
  };

  const pts = coordinates
    .map((c) => {
      const p = toXY(c.latitude, c.longitude);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const startPt = toXY(coordinates[0].latitude, coordinates[0].longitude);
  const endPt = toXY(
    coordinates[coordinates.length - 1].latitude,
    coordinates[coordinates.length - 1].longitude
  );

  return (
    <View style={styles.webMapBox}>
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        <SvgPolyline
          points={pts}
          fill="none"
          stroke="#EA580C"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx={startPt.x} cy={startPt.y} r={6} fill="#10B981" stroke="#FFFFFF" strokeWidth={2} />
        <Circle cx={endPt.x} cy={endPt.y} r={6} fill="#EF4444" stroke="#FFFFFF" strokeWidth={2} />
      </Svg>
      <Text style={styles.webHint}>GPS 轨迹预览（iPhone 真机将显示可缩放苹果地图街道）</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  webMapBox: {
    backgroundColor: '#EEF2F6',
    borderRadius: 20,
    overflow: 'hidden',
    alignItems: 'center',
    paddingBottom: 8,
  },
  webHint: {
    fontSize: 11,
    color: '#64748B',
  },
});
