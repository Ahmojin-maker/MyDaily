import { localDate, parseDay } from "./calendarDates";
export const RUNNING_PLAN_KEY = "mydaily.runningPlan.v1";
export type PlanKind = "E" | "M" | "T" | "I" | "R" | "L";
export type PlanInput = {
  referenceKm: number;
  referenceSeconds: number;
  referenceDate: string;
  sourceId?: string;
  goalKm: number;
  start: string;
  target: string;
  weekdays: number[];
  longDay: number;
  weeklyKm: number;
  time: string;
};
export type PlanSession = {
  id: string;
  date: string;
  time: string;
  kind: PlanKind;
  km: number;
  title: string;
  steps: string[];
  status: "planned" | "done" | "skipped";
  activityId?: string;
};
export type RunningPlan = {
  version: 1;
  id: string;
  input: PlanInput;
  vdot: number;
  paces: Record<"E" | "M" | "T" | "I" | "R", number>;
  sessions: PlanSession[];
};
const fail = () => {
  throw new Error("跑步计划数据格式错误，未覆盖本机数据");
};
const finite = (n: unknown, a: number, b: number): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= a && n <= b;
export function validDate(d: unknown): d is string {
  return (
    typeof d === "string" &&
    /^20\d{2}-\d{2}-\d{2}$/.test(d) &&
    localDate(parseDay(d)) === d
  );
}
export function addDays(day: string, n: number) {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return localDate(d);
}
export function dayCount(a: string, b: string) {
  return Math.round(
    (Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000,
  );
}
export function validateInput(i: PlanInput) {
  if (
    !i ||
    ![1.5, 3, 5, 10, 21.0975, 42.195].includes(i.referenceKm) ||
    !finite(i.referenceSeconds, 180, 30000) ||
    !validDate(i.referenceDate) ||
    ![5, 10, 21.0975, 42.195].includes(i.goalKm) ||
    !validDate(i.start) ||
    !validDate(i.target) ||
    dayCount(i.start, i.target) < 27 ||
    dayCount(i.start, i.target) > 167 ||
    !Array.isArray(i.weekdays) ||
    i.weekdays.length < 4 ||
    i.weekdays.length > 7 ||
    new Set(i.weekdays).size !== i.weekdays.length ||
    i.weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6) ||
    !i.weekdays.includes(i.longDay) ||
    !finite(i.weeklyKm, 10, 160) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(i.time) ||
    (i.sourceId !== undefined &&
      (typeof i.sourceId !== "string" || i.sourceId.length > 100))
  )
    throw new Error(
      "请填写有效成绩、4–7 个训练日、10–160 km 周跑量及 4–24 周目标日期",
    );
  if (i.referenceDate > i.start || dayCount(i.referenceDate, i.start) > 90)
    throw new Error("请使用开始日期前 90 天内的比赛或测试成绩");
  if (i.goalKm > 21.1 && (i.weeklyKm < 40 || dayCount(i.start, i.target) < 83))
    throw new Error("全马训练需至少 40 km 近期周跑量及 12 周准备时间");
  if (i.goalKm > 10 && i.weeklyKm < 20)
    throw new Error("半马及全马计划需至少 20 km 近期周跑量");
  const score = vdot(i.referenceKm, i.referenceSeconds);
  if (!finite(score, 15, 85))
    throw new Error("成绩超出当前计算范围，请核对距离与用时");
}
export function vdot(km: number, seconds: number) {
  const t = seconds / 60,
    v = (km * 1000) / t;
  return (
    (-4.6 + 0.182258 * v + 0.000104 * v * v) /
    (0.8 +
      0.1894393 * Math.exp(-0.012778 * t) +
      0.2989558 * Math.exp(-0.1932605 * t))
  );
}
function pace(oxygen: number) {
  const v =
    (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (oxygen + 4.6))) /
    0.000208;
  return 60000 / v;
}
export function paceText(seconds: number) {
  const t = Math.round(seconds);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
export function trainingPaces(score: number) {
  let lo = 90,
    hi = 20000;
  for (let n = 0; n < 70; n++) {
    const mid = (lo + hi) / 2;
    if (vdot(42.195, mid) > score) lo = mid;
    else hi = mid;
  }
  return {
    E: pace(score * 0.68),
    M: (lo + hi) / 2 / 42.195,
    T: pace(
      score *
        (0.8 +
          0.1894393 * Math.exp(-0.012778 * 60) +
          0.2989558 * Math.exp(-0.1932605 * 60)),
    ),
    I: pace(score),
    R: pace(score * 1.05),
  };
}
export function generatePlan(input: PlanInput, id: string): RunningPlan {
  validateInput(input);
  const score = vdot(input.referenceKm, input.referenceSeconds),
    paces = trainingPaces(score),
    sessions: PlanSession[] = [];
  const weeks = Math.ceil((dayCount(input.start, input.target) + 1) / 7);
  for (let w = 0; w < weeks; w++) {
    const dates = Array.from({ length: 7 }, (_, n) =>
      addDays(input.start, w * 7 + n),
    ).filter(
      (d) => d <= input.target && input.weekdays.includes(parseDay(d).getDay()),
    );
    const taper = w >= weeks - 2;
    const load =
      input.weeklyKm *
      Math.min(1.2, 1.05 ** w) *
      (taper ? (w === weeks - 1 ? 0.55 : 0.75) : w % 4 === 3 ? 0.8 : 1);
    const long = dates.find((d) => parseDay(d).getDay() === input.longDay);
    const quality =
      !taper && w >= 2 && load >= 25
        ? dates.find(
            (d) =>
              d !== long &&
              (!long || Math.abs(dayCount(d, long)) >= 2) &&
              parseDay(d).getDay() !== (input.longDay + 1) % 7 &&
              parseDay(d).getDay() !== (input.longDay + 6) % 7,
          )
        : undefined;
    const longKm = Math.min(load * 0.3, (150 * 60) / paces.E);
    const others =
      (load - longKm) / (input.weekdays.length - 1);
    for (const date of dates) {
      const km = Math.floor((date === long ? longKm : others) * 10) / 10;
      let kind: PlanKind = date === long ? "L" : "E";
      let steps = [
        `轻松跑 ${km.toFixed(1)} km，参考 ${paceText(paces.E)}/km，可按体感放慢`,
      ];
      if (date === quality) {
        const rotation: ("T" | "I" | "R" | "M")[] =
          input.goalKm > 10
            ? ["T", "M", "T"]
            : input.goalKm <= 5
              ? ["I", "R", "T"]
              : ["T", "I", "R"];
        const candidate = rotation[w % rotation.length];
        const cap = Math.min(
          load * { T: 0.1, I: 0.08, R: 0.05, M: 0.2 }[candidate],
          candidate === "T"
            ? 1200 / paces.T
            : candidate === "I"
              ? 10
              : candidate === "M"
                ? 28
                : 8,
          km - 2,
        );
        const bout =
          candidate === "M"
            ? 2
            : candidate === "T"
              ? 0.8
              : candidate === "I"
                ? 0.4
                : 0.2;
        const reps = Math.min(8, Math.floor(cap / bout));
        const recovery = candidate === "T" ? 0.15 : 0.2;
        if (reps >= 2 && reps * bout + (reps - 1) * recovery + 2 <= km) {
          kind = candidate;
          steps = [
            `热身 1 km · ${paceText(paces.E)}/km`,
            `${reps} × ${(bout * 1000).toFixed(0)} m · ${paceText(paces[kind])}/km`,
            `组间慢跑 ${(recovery * 1000).toFixed(0)} m，共 ${reps - 1} 次`,
            `放松 ${(km - 1 - reps * bout - (reps - 1) * recovery).toFixed(1)} km · ${paceText(paces.E)}/km`,
          ];
        }
      }
      sessions.push({
        id: `${id}-${date}`,
        date,
        time: input.time,
        kind,
        km,
        title:
          kind === "L"
            ? "长距离轻松跑"
            : kind === "E"
              ? "轻松跑"
              : `${kind} 配速训练`,
        steps,
        status: "planned",
      });
    }
  }
  return { version: 1, id, input, vdot: score, paces, sessions };
}
export function parseRunningPlan(raw: string): RunningPlan {
  const p = JSON.parse(raw);
  if (
    !p ||
    p.version !== 1 ||
    typeof p.id !== "string" ||
    !p.id ||
    p.id.length > 100
  )
    fail();
  validateInput(p.input);
  if (
    !finite(p.vdot, 15, 85) ||
    !p.paces ||
    ["E", "M", "T", "I", "R"].some((k) => !finite(p.paces[k], 60, 1800)) ||
    !Array.isArray(p.sessions) ||
    p.sessions.length > 168
  )
    fail();
  const ids = new Set(),
    dates = new Set(),
    activities = new Set();
  for (const s of p.sessions) {
    if (
      !s ||
      typeof s.id !== "string" ||
      s.id.length > 160 ||
      ids.has(s.id) ||
      !validDate(s.date) ||
      dates.has(s.date) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time) ||
      !["E", "M", "T", "I", "R", "L"].includes(s.kind) ||
      !finite(s.km, 0.1, 100) ||
      typeof s.title !== "string" ||
      s.title.length > 100 ||
      !Array.isArray(s.steps) ||
      s.steps.length > 10 ||
      s.steps.some((x: unknown) => typeof x !== "string" || x.length > 500) ||
      !["planned", "done", "skipped"].includes(s.status) ||
      (s.activityId !== undefined &&
        (typeof s.activityId !== "string" ||
          s.activityId.length > 100 ||
          activities.has(s.activityId) ||
          s.status !== "done"))
    )
      fail();
    ids.add(s.id);
    dates.add(s.date);
    if (s.activityId) activities.add(s.activityId);
  }
  return p;
}
export function planEvents(p: RunningPlan | null) {
  return (
    p?.sessions
      .filter((s) => s.status === "planned")
      .map((s) => {
        const start = `${s.date}T${s.time}:00`;
        const duration = s.km * p.paces.E;
        return {
          id: `plan-${s.id}`,
          title: `计划 · ${s.title} ${s.km.toFixed(1)}km`,
          start,
          end: new Date(
            new Date(start).getTime() + duration * 1000,
          ).toISOString(),
          location: "MyDaily 本机跑步计划",
          planned: true,
        };
      }) || []
  );
}
