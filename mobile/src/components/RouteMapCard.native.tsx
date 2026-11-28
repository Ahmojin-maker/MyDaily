import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import type { RouteMapProps } from './RouteMapCard';

export const RouteMapCard: React.FC<RouteMapProps> = ({ coordinates, region }) => {
  if (!coordinates || coordinates.length < 2 || !region) return null;

  const startCoord = coordinates[0];
  const endCoord = coordinates[coordinates.length - 1];

  return (
    <View style={styles.mapWrap}>
      <MapView
        style={styles.map}
        initialRegion={region}
        showsCompass
        showsScale
        pitchEnabled
        rotateEnabled
      >
        {/* Outer subtle halo for high contrast on streets */}
        <Polyline
          coordinates={coordinates}
          strokeColor="rgba(255,255,255,0.85)"
          strokeWidth={7.5}
          lineCap="round"
          lineJoin="round"
        />
        <Polyline
          coordinates={coordinates}
          strokeColor="#EA580C"
          strokeWidth={4.5}
          lineCap="round"
          lineJoin="round"
        />
        <Marker coordinate={startCoord} title="起点">
          <View style={[styles.pinDot, { backgroundColor: '#10B981' }]}>
            <Text style={styles.pinTxt}>起</Text>
          </View>
        </Marker>
        <Marker coordinate={endCoord} title="终点">
          <View style={[styles.pinDot, { backgroundColor: '#EF4444' }]}>
            <Text style={styles.pinTxt}>终</Text>
          </View>
        </Marker>
      </MapView>
    </View>
  );
};

const styles = StyleSheet.create({
  mapWrap: {
    height: 235,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  map: {
    width: '100%',
    height: '100%',
  },
  pinDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
  pinTxt: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
});
