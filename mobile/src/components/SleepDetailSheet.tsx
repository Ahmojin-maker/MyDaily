import React from "react";
import { Pressable, Text, View } from "react-native";
import type { GarminDailyData } from "../types";
import { KeyboardAwareSheet } from "./KeyboardAwareSheet";
export function SleepDetailSheet({
  visible,
  onClose,
  date,
  sleep,
}: {
  visible: boolean;
  onClose: () => void;
  date: string;
  sleep?: GarminDailyData["sleep"];
}) {
  const duration = (seconds: number | null | undefined) =>
    seconds == null
      ? "--"
      : `${Math.floor(Math.round(seconds / 60) / 60)}小时${Math.round(seconds / 60) % 60}分`;
  return (
    <KeyboardAwareSheet
      visible={visible}
      onClose={onClose}
      header={
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700" }}>
            睡眠详情 · {date}
          </Text>
          <Pressable accessibilityRole="button" onPress={onClose}>
            <Text>关闭</Text>
          </Pressable>
        </View>
      }
    >
      <View style={{ padding: 20, gap: 18 }}>
        {[
          ["睡眠时长", duration(sleep?.duration_seconds)],
          ["睡眠评分", sleep?.score == null ? "--" : `${sleep.score} 分`],
          ["睡眠评价", sleep?.qualifier || "--"],
          ["入睡时间", sleep?.sleep_start || "--"],
          ["起床时间", sleep?.wake_time || "--"],
          ["深睡", duration(sleep?.deep_seconds)],
          ["浅睡", duration(sleep?.light_seconds)],
          ["快速眼动", duration(sleep?.rem_seconds)],
          ["清醒", duration(sleep?.awake_seconds)],
        ].map(([label, value]) => (
          <View
            key={label}
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              gap: 16,
            }}
          >
            <Text style={{ color: "#62626C" }}>{label}</Text>
            <Text style={{ fontWeight: "600", flexShrink: 1 }}>{value}</Text>
          </View>
        ))}
        {!sleep ? <Text>暂未同步到当天睡眠数据，请刷新后再查看。</Text> : null}
      </View>
    </KeyboardAwareSheet>
  );
}
