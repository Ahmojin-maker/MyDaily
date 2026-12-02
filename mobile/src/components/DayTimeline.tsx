import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { fetchGarminDaily, fetchActivityCalendar } from "../services/api";
import { adjacentDay, timelineBlocks } from "../services/dayTimeline";
import { eventOnDay, localDate } from "../services/calendarDates";
import type {
  ActivityCalendarWorkout,
  CalendarEvent,
  GarminSleep,
} from "../types";
const time = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
export function DayTimeline({
  day,
  workouts,
  events,
  onDay,
}: {
  day: string;
  workouts: ActivityCalendarWorkout[];
  events: CalendarEvent[];
  onDay: (day: string) => void;
}) {
  const [result, setResult] = useState<{
    key: string;
    nights: { day: string; sleep?: GarminSleep }[];
    previous: ActivityCalendarWorkout[];
    hint: string;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const today = localDate(new Date());
  const key = day + ":" + retry;
  useEffect(() => {
    let live = true;
    const dates = [day, adjacentDay(day, 1)].filter((d) => d <= today);
    Promise.allSettled([
      ...dates.map(async (d) => {
        const r = await fetchGarminDaily(d);
        return { day: d, sleep: r.data?.sleep, error: r.error };
      }),
    ]).then(async (results) => {
      let previous: ActivityCalendarWorkout[] = [];
      let previousFailed = false;
      if (day.endsWith("-01")) {
        try {
          previous = (
            await fetchActivityCalendar(adjacentDay(day, -1).slice(0, 7))
          ).data.workouts;
        } catch {
          previousFailed = true;
        }
      }
      const nights = results.flatMap((r) =>
        r.status === "fulfilled" ? [r.value] : [],
      );
      const failed =
        previousFailed ||
        results.some((r) => r.status === "rejected") ||
        nights.some((n) => n.error);
      if (live)
        setResult({
          key,
          nights,
          previous,
          hint: failed
            ? "部分睡眠或跨月运动未更新，点击重试；已读取的记录仍会显示。"
            : "",
        });
    });
    return () => {
      live = false;
    };
  }, [day, key, today]);
  const saved = result?.key === key ? result : null;
  const { blocks, untimed } = timelineBlocks(
    day,
    [...workouts, ...(saved?.previous || [])],
    events.filter((e) => eventOnDay(e, day)),
    saved?.nights || [],
  );
  return (
    <Animated.View
      key={day}
      entering={FadeIn.duration(180)}
      style={{
        backgroundColor: "#FFF",
        margin: 12,
        borderRadius: 18,
        padding: 12,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <Pressable
          onPress={() => onDay(adjacentDay(day, -1))}
          accessibilityLabel="前一天"
        >
          <Text style={{ fontSize: 24, padding: 8 }}>‹</Text>
        </Pressable>
        <Text style={{ fontSize: 16, fontWeight: "700" }}>{day} 日程表</Text>
        <Pressable
          disabled={day >= today}
          onPress={() => onDay(adjacentDay(day, 1))}
          accessibilityLabel="后一天"
        >
          <Text
            style={{
              fontSize: 24,
              padding: 8,
              opacity: day >= today ? 0.3 : 1,
            }}
          >
            ›
          </Text>
        </Pressable>
      </View>
      {!saved && <ActivityIndicator accessibilityLabel="正在读取睡眠" />}
      {!!saved?.hint && (
        <Pressable onPress={() => setRetry((n) => n + 1)}>
          <Text style={{ color: "#95713F", padding: 8 }}>{saved.hint}</Text>
        </Pressable>
      )}
      {untimed.map((title) => (
        <Text
          key={title}
          style={{ backgroundColor: "#F0EDF9", padding: 8, marginBottom: 4 }}
        >
          {title}
        </Text>
      ))}
      <View style={{ height: 24 * 64 + 22 }}>
        {Array.from({ length: 25 }, (_, hour) => (
          <View
            key={hour}
            style={{
              position: "absolute",
              top: hour * 64,
              left: 0,
              right: 0,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <Text style={{ width: 46, color: "#929299", fontSize: 11 }}>
              {String(hour % 24).padStart(2, "0")}:00
            </Text>
            <View style={{ flex: 1, height: 1, backgroundColor: "#EBEBEF" }} />
          </View>
        ))}
        <View
          style={{
            position: "absolute",
            left: 48,
            right: 0,
            top: 0,
            height: 24 * 64,
          }}
        >
          {blocks.map((block) => (
            <View
              key={block.id}
              accessibilityLabel={`${block.title} ${time(block.start)}至${time(block.end)}`}
              style={{
                position: "absolute",
                top: (block.start / 60) * 64 + 1,
                height: Math.max(22, ((block.end - block.start) / 60) * 64 - 2),
                left: `${((block.column || 0) / (block.columns || 1)) * 100}%`,
                width: `${100 / (block.columns || 1)}%`,
                padding: 4,
                borderRadius: 5,
                backgroundColor: block.color + "20",
                borderLeftWidth: 3,
                borderColor: block.color,
                overflow: "hidden",
              }}
            >
              <Text
                numberOfLines={1}
                style={{ fontSize: 12, fontWeight: "700", color: block.color }}
              >
                {block.title}
              </Text>
              {block.end - block.start >= 35 && (
                <Text style={{ fontSize: 10, color: block.color }}>
                  {time(block.start)}–{time(block.end)}
                </Text>
              )}
              {!!block.detail && block.end - block.start >= 60 && (
                <Text
                  numberOfLines={2}
                  style={{ fontSize: 10, color: block.color }}
                >
                  {block.detail}
                </Text>
              )}
            </View>
          ))}
        </View>
      </View>
      {!blocks.length && saved && (
        <Text style={{ color: "#71717A" }}>当天暂无已读取的定时活动</Text>
      )}
    </Animated.View>
  );
}
