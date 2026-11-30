import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import front from '../assets/muscles/bodyFront.json';
import back from '../assets/muscles/bodyBack.json';
import outlines from '../assets/muscles/outlines.json';

export const muscleLabels: Record<string, string> = {
  chest: '胸肌',
  deltoids: '三角肌',
  biceps: '肱二头肌',
  triceps: '肱三头肌',
  forearm: '前臂',
  abs: '腹直肌',
  obliques: '腹斜肌',
  trapezius: '斜方肌',
  'upper-back': '上背／背阔肌',
  'lower-back': '下背竖脊肌',
  gluteal: '臀肌',
  quadriceps: '股四头肌',
  hamstring: '腘绳肌',
  adductors: '大腿内收肌',
  calves: '小腿肌群',
  tibialis: '胫骨前肌',
};
export function muscleTint(value: number, peak: number) {
  if (!value) return '#E8ECEF';
  const r = value / Math.max(value, peak, 1);
  return `rgb(${Math.round(195 - 180 * r)},${Math.round(230 - 110 * r)},${Math.round(250 - 25 * r)})`;
}
export function MuscleBody({ values }: { values: Record<string, number> }) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const peak = Math.max(1, ...Object.values(values));
  const size = width ? (width - 12) / 2 : 140;
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ gap: 10 }}
    >
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {[front, back].map((regions, index) => (
          <View key={index} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
            <Text style={{ color: '#64748B' }}>
              {index === 0 ? '正面' : '背面'}
            </Text>
            <Svg
              width={size}
              height={size * 2}
              viewBox={index === 0 ? '0 0 724 1448' : '724 0 724 1448'}
              accessibilityLabel={index === 0 ? '正面肌群分布' : '背面肌群分布'}
            >
              <Path
                d={outlines[index]}
                fill="#F9FAFB"
                stroke="#BEC7CD"
                strokeWidth={3}
              />
              {regions.map((region) => {
                const count = values[region.slug] || 0;
                const paths = Object.values(region.path).flat() as string[];
                return paths.map((d, i) => (
                  <Path
                    key={region.slug + '-' + i}
                    d={d}
                    fill={
                      region.slug === 'hair'
                        ? '#B8BEC3'
                        : muscleTint(count, peak)
                    }
                    stroke={selected === region.slug ? '#0369A1' : '#FFFFFF'}
                    strokeWidth={selected === region.slug ? 3 : 1.5}
                    accessibilityLabel={
                      muscleLabels[region.slug]
                        ? muscleLabels[region.slug] + ' ' + count + ' 组'
                        : undefined
                    }
                    onPress={
                      muscleLabels[region.slug]
                        ? () => setSelected(region.slug)
                        : undefined
                    }
                  />
                ));
              })}
            </Svg>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 12, color: '#64748B', textAlign: 'center' }}>
        {selected
          ? muscleLabels[selected] + ' · ' + (values[selected] || 0) + ' 组'
          : '点击肌群查看名称与组数'}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 5,
        }}
      >
        <Text style={{ fontSize: 11, color: '#64748B' }}>少</Text>
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => (
          <View
            key={v}
            style={{
              width: 20,
              height: 9,
              borderRadius: 3,
              backgroundColor: muscleTint(v, 1),
            }}
          />
        ))}
        <Text style={{ fontSize: 11, color: '#64748B' }}>多</Text>
      </View>
    </View>
  );
}
