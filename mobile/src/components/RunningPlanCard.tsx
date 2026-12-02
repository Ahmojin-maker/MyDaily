import { randomUUID } from "expo-crypto";
import React, { useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { GarminRunningHubData } from "../types";
import { localDate, parseDay } from "../services/calendarDates";
import {
  addDays,
  dayCount,
  generatePlan,
  paceText,
  type PlanInput,
  type PlanSession,
  type RunningPlan,
} from "../services/runningPlan";
import {
  updateRunningPlan,
  useRunningPlan,
} from "../services/runningPlanStorage";
export function RunningPlanCard({ hub }: { hub: GarminRunningHubData | null }) {
  const { plan, error } = useRunningPlan();
  const today = localDate(new Date());
  const [open, setOpen] = useState(false),
    [form, setForm] = useState(false),
    [preview, setPreview] = useState<RunningPlan | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [input, setInput] = useState<PlanInput>({
    referenceKm: 5,
    referenceSeconds: 1800,
    referenceDate: today,
    goalKm: 10,
    start: today,
    target: addDays(today, 83),
    weekdays: [0, 2, 4, 6],
    longDay: 0,
    weeklyKm: 20,
    time: "18:00",
  });
  const [clock, setClock] = useState(""),
    [edit, setEdit] = useState<PlanSession | null>(null);
  const [showHelp,setShowHelp]=useState(false);
  const [allWeeks,setAllWeeks]=useState(false);
  const [expanded,setExpanded]=useState<string|null>(null);
  const runs = (hub?.months.flatMap((m) => m.runs) || []).filter(
    (r) => r.date <= today,
  );
  const weekStart = addDays(today, -((parseDay(today).getDay() + 6) % 7));
  const weekSessions =
    plan?.sessions.filter(
      (s) => s.date >= weekStart && s.date < addDays(weekStart, 7),
    ) || [];
  const visibleSessions = (preview||plan)?.sessions.filter(s=>allWeeks || (s.date>=weekStart && s.date<addDays(weekStart,7))) || [];
  const overdue = plan?.sessions.filter(s=>s.date<today&&s.status==="planned") || [];
  const next = plan?.sessions.find(
    (s) => s.date >= today && s.status === "planned",
  );
  const display = preview || plan;
  const patch = (p: Partial<PlanInput>) => {
    setInput((v) => ({ ...v, ...p }));
    setPreview(null);
  };
  const action = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setMessage("");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "保存失败");
    } finally {
      setBusy(false);
    }
  };
  const savePreview = () =>
    action(async () => {
      if (!preview) return;
      await updateRunningPlan(() => preview);
      setPreview(null);
      setForm(false);
    });
  const change = (session: PlanSession) =>
    action(() =>
      updateRunningPlan((current) => {
        if (!current || current.id !== plan?.id)
          throw new Error("计划已变化，请重新打开");
        return {
          ...current,
          sessions: current.sessions
            .map((s) => (s.id === session.id ? session : s))
            .sort((a, b) => a.date.localeCompare(b.date)),
        };
      }),
    );
  const field = (label: string, value: string, set: (v: string) => void) => (
    <View style={s.field}>
      <Text style={s.hint}>{label}</Text>
      <TextInput
        style={s.input}
        value={value}
        onChangeText={set}
        autoCapitalize="none"
        accessibilityLabel={label}
      />
    </View>
  );
  const button = (title: string, onPress: () => void, selected = false) => (
    <Pressable
      disabled={busy}
      onPress={onPress}
      style={[s.button, selected && s.selected]}
    >
      <Text style={{ color: selected ? "#5B21B6" : "#334155", fontSize: 12 }}>
        {title}
      </Text>
    </Pressable>
  );
  return (
    <>
      <Pressable
        style={s.card}
        onPress={() => {
          setOpen(true);
          setForm(!plan);
        }}
        accessibilityRole="button"
      >
        <Text style={s.title}>丹尼尔斯跑步计划 ›</Text>
        <Text style={s.hint}>
          {next
            ? `${next.date === today ? "今天" : next.date} · ${next.title} ${next.km.toFixed(1)} km · ${paceText(plan!.paces[next.kind === "L" ? "E" : next.kind])}/km`
            : plan
              ? "暂无待执行训练"
              : "根据近期成绩与可训练日期，生成本机计划"}
        </Text>
        <Text style={s.hint}>
          本周完成 {weekSessions.filter((x) => x.status === "done").length}/
          {weekSessions.length} 次
        </Text>
        {overdue.length>0 && <Text style={s.hint}>有 {overdue.length} 次训练待确认</Text>}
        {!!error && <Text style={s.error}>{error}</Text>}
      </Pressable>
      <Modal
        visible={open}
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: "#F5F5F4" }}>
          <View style={s.header}>
            {button("关闭", () => setOpen(false))}
            <Text style={s.title}>跑步计划</Text>
            {button("新建", () => {
              setForm(true);
              setPreview(null);
            })}
          </View>
          <ScrollView
            contentContainerStyle={{ padding: 16, gap: 12 }}
            keyboardShouldPersistTaps="handled"
          >
            {button("ⓘ 配速与计划说明",()=>setShowHelp(!showHelp))}
            {showHelp && <Text style={s.hint}>
              本机按 VDOT 近似公式与原创保守规则生成。E 轻松 / M 马拉松 / T 阈值
              / I 间歇 / R
              重复。配速依据当前能力；训练日可调整，目标日不会自动安排一次全程比赛。
            </Text>}
            {!!message && <Text style={s.error}>{message}</Text>}
            {!!error && <Text style={s.error}>{error}</Text>}
            {form && (
              <View style={s.card}>
                <Text style={s.title}>近期比赛 / 测试成绩</Text>
                <Text style={s.hint}>
                  选一条真实全力成绩，或手动填写；普通慢跑不适合作为能力测试。
                </Text>
                <ScrollView horizontal>
                  {runs
                    .filter((r) => dayCount(r.date, today) <= 90)
                    .slice(0, 20)
                    .map((r) => (
                      <View key={r.id}>
                        {button(
                          `${r.date} · ${r.distance_km?.toFixed(1)}km`,
                          () => {
                            if (!r.distance_km || !r.duration_minutes) return;
                            if(!r.duration_seconds){setMessage("这条缓存缺少精确秒数，请刷新佳明记录或手动填写实际用时");return;}
                            const km = [1.5, 3, 5, 10, 21.0975, 42.195].find(
                              (k) =>
                                Math.abs(k - r.distance_km!) <
                                Math.max(0.15, k * 0.02),
                            );
                            if (!km) {
                              setMessage(
                                "请选择接近标准距离的成绩，或手动填写测试距离与用时",
                              );
                              return;
                            }
                            patch({
                              referenceKm: km,
                              referenceSeconds: r.duration_seconds ?? Math.round(r.duration_minutes * 60),
                              referenceDate: r.date,
                              sourceId: r.id,
                            });
                            setClock(
                              `${Math.floor((r.duration_seconds ?? r.duration_minutes*60)/60)}:${String(Math.round(r.duration_seconds ?? r.duration_minutes*60) % 60).padStart(2, "0")}`,
                            );
                          },
                        )}
                      </View>
                    ))}
                </ScrollView>
                <View style={s.row}>
                  {[1.5, 3, 5, 10, 21.0975, 42.195].map((k) => (
                    <View key={k}>
                      {button(
                        `${k}km`,
                        () => patch({ referenceKm: k, sourceId: undefined }),
                        input.referenceKm === k,
                      )}
                    </View>
                  ))}
                </View>
                {field("成绩用时（分:秒，可超过60分）", clock, (v) => {
                  setClock(v);
                  patch({ sourceId: undefined });
                })}
                {field("成绩日期 YYYY-MM-DD", input.referenceDate, (v) =>
                  patch({ referenceDate: v, sourceId: undefined }),
                )}
                <Text style={s.title}>目标与训练安排</Text>
                <View style={s.row}>
                  {[5, 10, 21.0975, 42.195].map((k) => (
                    <View key={k}>
                      {button(
                        `${k}km`,
                        () => patch({ goalKm: k }),
                        input.goalKm === k,
                      )}
                    </View>
                  ))}
                </View>
                {field("开始日期 YYYY-MM-DD", input.start, (v) =>
                  patch({ start: v }),
                )}
                {field("目标日期 YYYY-MM-DD（4–24周）", input.target, (v) =>
                  patch({ target: v }),
                )}
                {field("近期稳定周跑量 km", String(input.weeklyKm), (v) =>
                  patch({ weeklyKm: Number(v) }),
                )}
                <Text style={s.hint}>
                  过去4个完整周平均{" "}
                  {(
                    runs
                      .filter(
                        (r) =>
                          r.date >= addDays(weekStart, -28) &&
                          r.date < weekStart,
                      )
                      .reduce((n, r) => n + (r.distance_km || 0), 0) / 4
                  ).toFixed(1)}{" "}
                  km（只统计已读取记录，缺失周按0；请核对）
                </Text>
                <Text style={s.hint}>训练日（至少4天）</Text>
                <View style={s.row}>
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <View key={d}>
                      {button(
                        "日一二三四五六"[d],
                        () =>
                          patch({
                            weekdays: input.weekdays.includes(d)
                              ? input.weekdays.filter((n) => n !== d)
                              : [...input.weekdays, d],
                          }),
                        input.weekdays.includes(d),
                      )}
                    </View>
                  ))}
                </View>
                <Text style={s.hint}>长距离日</Text>
                <View style={s.row}>
                  {input.weekdays.map((d) => (
                    <View key={d}>
                      {button(
                        "日一二三四五六"[d],
                        () => patch({ longDay: d }),
                        input.longDay === d,
                      )}
                    </View>
                  ))}
                </View>
                {field("默认训练时间 HH:mm", input.time, (v) =>
                  patch({ time: v }),
                )}
                {button("生成预览", () => {
                  try {
                    if (!/^\d{1,3}:[0-5]\d$/.test(clock))
                      throw new Error("用时请填写 分:秒");
                    const [m, ss] = clock.split(":").map(Number);
                    const candidate = generatePlan(
                      { ...input, referenceSeconds: m * 60 + ss },
                      randomUUID(),
                    );
                    setPreview(candidate);
                    setMessage("");
                  } catch (e) {
                    setMessage((e as Error).message);
                  }
                })}
              </View>
            )}
            {display && (
              <>
                <View style={s.card}>
                  <Text style={s.title}>
                    {preview ? "预览 · 尚未保存" : "当前计划"} · VDOT{" "}
                    {display.vdot.toFixed(1)}
                  </Text>
                  <Text style={s.hint}>
                    {display.input.start} — {display.input.target} · 目标{" "}
                    {display.input.goalKm}km
                  </Text>
                  <View style={s.row}>
                    {Object.entries(display.paces).map(([k, v]) => (
                      <Text key={k} style={s.hint}>
                        {k} {paceText(v)}/km
                      </Text>
                    ))}
                  </View>
                  {preview &&
                    button("确认保存计划", () => {
                      if (plan)
                        Alert.alert(
                          "替换现有计划？",
                          "原计划与完成记录将被替换，可先在设置导出备份。",
                          [
                            { text: "取消" },
                            { text: "替换", onPress: savePreview },
                          ],
                        );
                      else void savePreview();
                    })}
                </View>
                {button(allWeeks ? "只看本周" : "查看全部周",()=>setAllWeeks(!allWeeks))}
                {visibleSessions.map((session, index) => {
                  const candidates = runs.filter(
                    (r) =>
                      r.date === session.date &&
                      r.distance_km &&
                      Math.abs(r.distance_km - session.km) <=
                        Math.max(1, session.km * 0.2) &&
                      !display.sessions.some((x) => x.activityId === r.id),
                  );
                  return (
                    <View key={session.id} style={s.card}>
                      {(index === 0 ||
                        Math.floor(
                          dayCount(display.input.start, session.date) / 7,
                        ) !==
                          Math.floor(
                            dayCount(
                              display.input.start,
                              visibleSessions[index - 1].date,
                            ) / 7,
                          )) && (
                        <Text style={s.hint}>
                          第{" "}
                          {Math.floor(
                            dayCount(display.input.start, session.date) / 7,
                          ) + 1}{" "}
                          周
                        </Text>
                      )}
                      <Text style={s.title}>
                        {session.date} {session.time} · {session.title}
                      </Text>
                      <Text style={s.hint}>
                        {session.km.toFixed(1)} km ·{" "}
                        {session.status === "done"
                          ? "已完成"
                          : session.status === "skipped"
                            ? "已跳过"
                            : "待训练"}
                      </Text>
                      {button(expanded===session.id ? "收起训练" : "查看训练",()=>setExpanded(expanded===session.id?null:session.id))}
                      {expanded===session.id && session.steps.map((step, n) => (
                        <Text key={n} style={s.hint}>
                          {step}
                        </Text>
                      ))}
                      {!preview && expanded===session.id && (
                        <>
                          <View style={s.row}>
                            {button("调整日期", () => setEdit({ ...session }))}
                            {button(
                              session.status === "done" ||
                                session.status === "skipped"
                                ? "恢复待训练"
                                : "跳过",
                              () => {
                                void change({
                                  ...session,
                                  status:
                                    "planned" === session.status
                                      ? "skipped"
                                      : "planned",
                                  activityId: undefined,
                                });
                              },
                            )}
                            {session.status === "planned" &&
                              session.date <= today &&
                              button("确认完成", () => {
                                void change({ ...session, status: "done" });
                              })}
                          </View>
                          {session.status === "planned" &&
                            candidates.map((r) => (
                              <View key={r.id}>
                                {button(
                                  `关联佳明完成 · ${r.name} ${r.distance_km}km`,
                                  () => {
                                    void change({
                                      ...session,
                                      status: "done",
                                      activityId: r.id,
                                    });
                                  },
                                )}
                              </View>
                            ))}
                          {edit?.id === session.id && (
                            <>
                              {field("调整日期 YYYY-MM-DD", edit.date, (v) =>
                                setEdit({ ...edit, date: v }),
                              )}
                              {field("调整时间 HH:mm", edit.time, (v) =>
                                setEdit({ ...edit, time: v }),
                              )}
                              {button("保存调整", () => {
                                if (
                                  !/^20\d{2}-\d{2}-\d{2}$/.test(edit.date) ||
                                  localDate(parseDay(edit.date)) !==
                                    edit.date ||
                                  display.sessions.some(
                                    (s) =>
                                      s.id !== edit.id && s.date === edit.date,
                                  )
                                ) {
                                  setMessage("日期无效或当天已有训练");
                                  return;
                                }
                                const hard = (s: PlanSession) =>
                                  !["E"].includes(s.kind);
                                if (
                                  hard(edit) &&
                                  display.sessions.some(
                                    (s) =>
                                      s.id !== edit.id &&
                                      hard(s) &&
                                      Math.abs(dayCount(s.date, edit.date)) < 2,
                                  )
                                ) {
                                  setMessage(
                                    "请在质量课与长距离训练之间至少间隔一天",
                                  );
                                  return;
                                }
                                void change(edit);
                                setEdit(null);
                              })}
                            </>
                          )}
                        </>
                      )}
                    </View>
                  );
                })}
                {!preview &&
                  button("删除计划", () =>
                    Alert.alert(
                      "删除本机计划？",
                      "已同步的佳明记录不会改变。",
                      [
                        { text: "取消" },
                        {
                          text: "删除",
                          style: "destructive",
                          onPress: () => {
                            void action(() => updateRunningPlan(() => null));
                            setForm(true);
                          },
                        },
                      ],
                    ),
                  )}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
const s = StyleSheet.create({
  card: { padding: 16, borderRadius: 20, backgroundColor: "white", gap: 10 },
  title: { fontSize: 15, fontWeight: "700", color: "#18181B" },
  hint: { fontSize: 12, color: "#64748B", lineHeight: 19 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  button: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#EEF2F6",
  },
  selected: { backgroundColor: "#EDE9FE" },
  field: { gap: 5 },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    padding: 10,
    backgroundColor: "#FFF",
    color: "#18181B",
  },
  header: {
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  error: { color: "#DC2626", fontSize: 12 },
});
