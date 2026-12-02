import type {
  ActivityCalendarWorkout,
  CalendarEvent,
  GarminSleep,
} from "../types";
import { localDate, parseDay } from "./calendarDates";
export type DayBlock = {
  id: string;
  title: string;
  start: number;
  end: number;
  color: string;
  detail?: string;
  column?: number;
  columns?: number;
};
const minute = 60000;
function clock(day: string, text: string | null | undefined): number | null {
  if (!text || !/^\d{1,2}:\d{2}(:\d{2})?$/.test(text)) return null;
  const [h, m, s = 0] = text.split(":").map(Number);
  if (h > 23 || m > 59 || s > 59) return null;
  const date = parseDay(day);
  date.setHours(h, m, s, 0);
  return date.getTime();
}
export function timelineBlocks(
  day: string,
  workouts: ActivityCalendarWorkout[],
  events: CalendarEvent[],
  nights: { day: string; sleep?: GarminSleep }[],
) {
  const from = parseDay(day).getTime();
  const tomorrow = parseDay(day);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const to = tomorrow.getTime();
  const blocks: DayBlock[] = [];
  const untimed: string[] = [];
  function add(
    id: string,
    title: string,
    start: number | null,
    end: number | null,
    color: string,
    detail?: string,
  ) {
    if (
      start == null ||
      end == null ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= start
    ) {
      untimed.push(title);
      return;
    }
    if (start >= to || end <= from) return;
    const a = new Date(Math.max(from, start)),
      b = new Date(Math.min(to, end));
    const minutes = (d: Date) =>
      d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
    blocks.push({
      id,
      title,
      start: minutes(a),
      end: end >= to ? 1440 : minutes(b),
      color,
      detail,
    });
  }
  for (const event of events) {
    if (event.allDay) {
      untimed.push("全天 · " + event.title);
      continue;
    }
    add(
      "event-" + event.id + "-" + event.start,
      event.title,
      Date.parse(event.start),
      Date.parse(event.end),
      event.planned ? "#8B5CF6" : "#249DBB",
      event.location,
    );
  }
  for (const row of workouts) {
    const start = clock(row.date, row.start_time);
    const duration = row.duration_seconds ?? row.duration_minutes * 60;
    if (
      row.date === day ||
      (row.date < day && start != null && start + duration * 1000 > from)
    )
      add(
        "sport-" + row.id,
        row.name || row.category_cn,
        start,
        start == null ? null : start + duration * 1000,
        row.sport === "strength"
          ? "#9469CE"
          : row.sport === "cycling"
            ? "#4985DA"
            : "#29A77F",
        row.location,
      );
  }
  for (const night of nights) {
    const sleep = night.sleep;
    if (!sleep) continue;
    let start = clock(night.day, sleep.sleep_start);
    const end = clock(night.day, sleep.wake_time);
    if (start != null && end != null && start > end) {
      const d = new Date(start);
      d.setDate(d.getDate() - 1);
      start = d.getTime();
    }
    if (start != null && end != null)
      add("sleep-" + night.day, "睡眠", start, end, "#7178CB");
    else if (night.day === day && sleep.duration_seconds)
      untimed.push("睡眠 · 起止时间未提供");
    for (const [i, nap] of (sleep.naps || []).entries()) {
      const a = clock(night.day, nap.start_time);
      add(
        `nap-${night.day}-${i}`,
        "小睡",
        a,
        a == null ? null : a + nap.duration_minutes * minute,
        "#9399DB",
      );
    }
  }
  return { blocks: layoutBlocks(blocks), untimed: [...new Set(untimed)] };
}
export function layoutBlocks(items: DayBlock[]): DayBlock[] {
  const rows = items
    .map((row) => ({ ...row }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let group: DayBlock[] = [],
    ends: number[] = [],
    maxEnd = -1;
  function finish() {
    for (const row of group) row.columns = ends.length;
    group = [];
    ends = [];
  }
  for (const row of rows) {
    if (row.start >= maxEnd) finish();
    let col = ends.findIndex((end) => end <= row.start);
    if (col < 0) col = ends.length;
    ends[col] = Math.max(row.end, row.start + 22);
    row.column = col;
    group.push(row);
    maxEnd = Math.max(...ends);
  }
  finish();
  return rows;
}
export function adjacentDay(day: string, offset: number) {
  const d = parseDay(day);
  d.setDate(d.getDate() + offset);
  return localDate(d);
}
