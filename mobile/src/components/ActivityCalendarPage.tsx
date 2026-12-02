import { useRunningPlan } from "../services/runningPlanStorage";
import { planEvents } from "../services/runningPlan";
import { DayTimeline } from "./DayTimeline";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchActivityCalendar } from "../services/api";
import { readMonthCalendar } from "../services/appleSync";
import {
  eventOnDay,
  localDate,
  monthDays,
  parseDay,
} from "../services/calendarDates";
import type { ActivityCalendarWorkout, CalendarEvent } from "../types";

interface Props {
  visible: boolean;
  selectedDate: string;
  onClose: () => void;
  onSelectDate: (day: string) => void;
}
const labels = {
  running: "跑步",
  cycling: "骑行",
  strength: "健身",
  other: "运动",
};
function summary(
  rows: ActivityCalendarWorkout[],
  sport: "running" | "cycling" | "strength",
) {
  const items = rows.filter((row) => row.sport === sport);
  if (!items.length) return null;
  if (sport === "strength") {
    const known = items.filter((row) => row.volume_kg != null);
    if (!known.length) return "容量未知";
    return `${Math.round(known.reduce((n, row) => n + (row.volume_kg ?? 0), 0)).toLocaleString()}${known.length < items.length ? "+" : ""}kg·次`;
  }
  if (items.every((row) => row.distance_km == null)) return "距离未知";
  return `${items.reduce((n, row) => n + (row.distance_km ?? 0), 0).toFixed(1)}km`;
}
export function ActivityCalendarPage({
  visible,
  selectedDate,
  onClose,
  onSelectDate,
}: Props) {
  const { plan } = useRunningPlan();
  const planned = planEvents(plan);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [day, setDay] = useState(selectedDate);
  const [month, setMonth] = useState(selectedDate.slice(0, 7));
  const [jump, setJump] = useState("");
  const [jumpOpen, setJumpOpen] = useState(false);
  const [result, setResult] = useState<{
    key: string;
    workouts: ActivityCalendarWorkout[];
    hint: string;
  } | null>(null);
  const [calendarResult, setCalendarResult] = useState<{
    key: string;
    events: CalendarEvent[];
    hint: string;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const queryKey = `${month}:${retry}`;
  const workouts = result?.key === queryKey ? result.workouts : [];
  const events: CalendarEvent[] = [
    ...(calendarResult?.key === queryKey ? calendarResult.events : []),
    ...planned,
  ];
  const loading = result?.key !== queryKey;
  const hint = result?.key === queryKey ? result.hint : "";
  const calendarHint =
    calendarResult?.key === queryKey ? calendarResult.hint : "";
  const today = localDate(new Date());
  useEffect(() => {
    if (!visible) return;
    let live = true;
    fetchActivityCalendar(month, retry > 0, (saved) => {
      if (live)
        setResult({
          key: queryKey,
          workouts: saved.workouts,
          hint: "展示本机缓存，正在后台更新",
        });
    })
      .then((data) => {
        if (live)
          setResult({
            key: queryKey,
            workouts: data.data.workouts,
            hint: data.offline ? "离线缓存，可能不是最新记录" : "",
          });
      })
      .catch(() => {
        if (live)
          setResult({ key: queryKey, workouts: [], hint: "运动记录加载失败" });
      });
    readMonthCalendar(month)
      .then((data) => {
        if (live)
          setCalendarResult({
            key: queryKey,
            events: data.events,
            hint: data.granted ? "" : "开启手机日历权限后，可显示活动与地点。",
          });
      })
      .catch(() => {
        if (live)
          setCalendarResult({
            key: queryKey,
            events: [],
            hint: "手机日历读取失败，可稍后重试。",
          });
      });
    return () => {
      live = false;
    };
  }, [visible, month, retry, queryKey]);
  function moveMonth(offset: number) {
    const date = parseDay(`${month}-01`);
    date.setMonth(date.getMonth() + offset);
    const next = localDate(date).slice(0, 7);
    if (next <= "2099-12" && next >= "1900-01") {
      setMonth(next);
      setDay(`${next}-01`);
    }
  }
  const selectedWorkouts = workouts.filter((row) => row.date === day);
  const selectedEvents = events.filter((event) => eventOnDay(event, day));
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Pressable onPress={onClose}>
            <Text style={styles.link}>关闭</Text>
          </Pressable>
          <Text style={styles.title}>生活日历</Text>
          <Pressable
            onPress={() => {
              setDay(today);
              setMonth(today.slice(0, 7));

            }}
          >
            <Text style={styles.link}>今天</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {dailyOpen ? (
            <>
              <Pressable onPress={() => setDailyOpen(false)}>
                <Text style={styles.link}>‹ 返回月历</Text>
              </Pressable>
              {loading && (
                <ActivityIndicator accessibilityLabel="正在读取当月运动" />
              )}
              {!!hint && (
                <Pressable onPress={() => setRetry((v) => v + 1)}>
                  <Text style={styles.hint}>{hint} · 重试</Text>
                </Pressable>
              )}
              {!!calendarHint && (
                <Text style={styles.hint}>{calendarHint}</Text>
              )}
              <DayTimeline
                key={day}
                day={day}
                workouts={workouts}
                events={events}
                onDay={(next) => {
                  setDay(next);
                  setMonth(next.slice(0, 7));
                }}
              />
            </>
          ) : (
            <View>
              <View style={styles.header}>
                <Pressable onPress={() => moveMonth(-1)}>
                  <Text style={styles.arrow}>‹</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setJump(month);
                    setJumpOpen(!jumpOpen);
                  }}
                >
                  <Text style={styles.title}>
                    {month.replace("-", " 年 ")} 月 ▾
                  </Text>
                </Pressable>
                <Pressable
                  disabled={month >= "2099-12"}
                  onPress={() => moveMonth(1)}
                >
                  <Text
                    style={[styles.arrow, month >= "2099-12" && styles.dim]}
                  >
                    ›
                  </Text>
                </Pressable>
              </View>
              {jumpOpen ? (
                <View style={styles.header}>
                  <TextInput
                    style={styles.input}
                    value={jump}
                    onChangeText={setJump}
                    placeholder="YYYY-MM，例如 2024-01"
                    maxLength={7}
                    accessibilityLabel="跳转年月"
                  />
                  <Pressable
                    onPress={() => {
                      if (
                        /^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(jump) &&
                        jump <= "2099-12"
                      ) {
                        setMonth(jump);
                        setDay(`${jump}-01`);
                        setJumpOpen(false);
                      }
                    }}
                  >
                    <Text style={styles.link}>跳转</Text>
                  </Pressable>
                </View>
              ) : null}
              <View style={styles.grid}>
                {["一", "二", "三", "四", "五", "六", "日"].map((label) => (
                  <Text key={label} style={styles.weekday}>
                    {label}
                  </Text>
                ))}
              </View>
              <View style={styles.grid}>
                {monthDays(month).map((date) => {
                  const rows = workouts.filter((row) => row.date === date);
                  const dailyEvents = events.filter((event) =>
                    eventOnDay(event, date),
                  );
                  return (
                    <Pressable
                      key={date}
                      onPress={() => {
                        setDay(date);
                        setDailyOpen(true);
                        if (!date.startsWith(month)) setMonth(date.slice(0, 7));
                      }}
                      accessibilityLabel={`${date}，${rows.length}次运动，${dailyEvents.length}项日历活动`}
                      style={[
                        styles.cell,
                        day === date && styles.selected,
                        !date.startsWith(month) && styles.dim,
                      ]}
                    >
                      <Text style={styles.day}>{Number(date.slice(-2))}</Text>
                      {(["running", "cycling", "strength"] as const).map(
                        (sport) => {
                          const value = summary(rows, sport);
                          return value ? (
                            <View
                              key={sport}
                              style={[
                                styles.band,
                                {
                                  backgroundColor:
                                    sport === "running"
                                      ? "#D9F8E9"
                                      : sport === "cycling"
                                        ? "#DDEAFF"
                                        : "#EAE0FF",
                                },
                              ]}
                            >
                              <Text numberOfLines={1} style={styles.bandText}>
                                {labels[sport]}
                              </Text>
                              <Text
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                style={styles.bandText}
                              >
                                {value}
                              </Text>
                            </View>
                          ) : null;
                        },
                      )}
                      {rows.some((row) => row.sport === "other") ? (
                        <Text style={styles.event} numberOfLines={1}>
                          其他运动
                        </Text>
                      ) : null}
                      {dailyEvents.filter(e=>e.planned).map(e=><Text key={e.id} numberOfLines={2} style={[styles.event,{backgroundColor:"#EDE9FE",color:"#6D28D9"}]}>{e.title}</Text>)}
                      {dailyEvents.filter(e=>!e.planned).length > 0 ? (
                        <Text
                          style={[
                            styles.event,
                            false && {
                              color: "#6D28D9",
                              backgroundColor: "#EDE9FE",
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {dailyEvents.find(e=>!e.planned)?.title}
                          {dailyEvents.filter(e=>!e.planned).length > 1
                            ? ` +${dailyEvents.filter(e=>!e.planned).length - 1}`
                            : ""}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
              {loading ? <ActivityIndicator style={styles.loader} /> : null}
              {hint ? (
                <Pressable onPress={() => setRetry((value) => value + 1)}>
                  <Text style={styles.hint}>{hint} · 重试</Text>
                </Pressable>
              ) : null}
              {calendarHint ? (
                <Text style={styles.hint}>{calendarHint}</Text>
              ) : null}
              <View style={styles.details}>
                <Text style={styles.title}>{day}</Text>
                {selectedWorkouts.map((row) => (
                  <View key={row.id} style={styles.detail}>
                    <Text style={styles.name}>
                      {row.name || labels[row.sport]}
                    </Text>
                    <Text style={styles.hint}>
                      {row.sport === "other"
                        ? row.category_cn
                        : `${labels[row.sport]} · ${summary([row], row.sport)}`}{" "}
                      · {row.duration_text}
                      {row.location ? ` · ${row.location}` : ""}
                    </Text>
                  </View>
                ))}
                {selectedEvents.map((event) => (
                  <View key={event.id} style={styles.detail}>
                    <Text style={styles.name}>{event.title}</Text>
                    {event.location ? (
                      <Text style={styles.hint}>{event.location}</Text>
                    ) : null}
                  </View>
                ))}
                {!loading &&
                selectedWorkouts.length === 0 &&
                selectedEvents.length === 0 ? (
                  <Text style={styles.hint}>
                    当天暂无已读取的运动或日历活动
                  </Text>
                ) : null}
                <Text style={styles.hint}>
                  健身容量：重量 × 次数（kg·次）；“+”表示仍有训练缺少组明细。
                </Text>
              </View>
            </View>
          )}
        </ScrollView>
        <Pressable
          disabled={dailyOpen && day > today}
          style={[styles.button, dailyOpen && day > today && { opacity: 0.5 }]}
          onPress={() => (dailyOpen ? onSelectDate(day) : setDailyOpen(true))}
        >
          <Text style={styles.buttonText}>
            {dailyOpen
              ? day > today
                ? "未来日期暂无健康数据"
                : "查看当天数据"
              : "查看当天日程表"}
          </Text>
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F5F4F0" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  content: { paddingBottom: 24 },
  title: { fontSize: 18, fontWeight: "700", color: "#18181B" },
  link: { fontSize: 16, color: "#167B74", paddingVertical: 8 },
  arrow: { fontSize: 34, color: "#167B74", paddingHorizontal: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 7 },
  weekday: {
    width: "14.285714%",
    textAlign: "center",
    paddingVertical: 12,
    color: "#71717A",
  },
  cell: {
    width: "14.285714%",
    minHeight: 125,
    padding: 3,
    borderWidth: 1,
    borderColor: "#F5F4F0",
    backgroundColor: "#FFF",
  },
  selected: { borderColor: "#167B74", backgroundColor: "#F0FAF6" },
  dim: { opacity: 0.35 },
  day: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 6,
    textAlign: "center",
    color: "#27272A",
  },
  band: { borderRadius: 3, paddingVertical: 3, marginBottom: 3 },
  bandText: { fontSize: 9, textAlign: "center", color: "#263342" },
  event: {
    fontSize: 9,
    color: "#7C5B31",
    backgroundColor: "#FFF0D6",
    marginBottom: 3,
    paddingVertical: 3,
  },
  details: {
    padding: 18,
    margin: 12,
    borderRadius: 22,
    backgroundColor: "#FFF",
  },
  detail: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E4E4E7",
  },
  name: { fontSize: 15, color: "#27272A", fontWeight: "600" },
  hint: {
    fontSize: 12,
    lineHeight: 19,
    color: "#71717A",
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  loader: { margin: 12 },
  button: {
    backgroundColor: "#167B74",
    borderRadius: 18,
    padding: 16,
    marginHorizontal: 18,
    marginBottom: 8,
  },
  buttonText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  input: {
    flex: 1,
    padding: 10,
    backgroundColor: "#FFF",
    borderRadius: 10,
    marginRight: 12,
  },
});
