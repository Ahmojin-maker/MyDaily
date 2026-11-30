import { Platform } from 'react-native';
import * as Calendar from 'expo-calendar/legacy';
import type { AppleEventItem, AppleReminderItem, CalendarEvent } from '../types';

function toClock(d: string | Date | undefined | null): string {
  if (!d) return '';
  const dt = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(dt.getTime())) return '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getDayBounds(dateStr: string): { start: Date; end: Date } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const end = new Date(y, m - 1, d, 23, 59, 59, 999);
  return { start, end };
}

export interface AppleSyncResult {
  calendarGranted: boolean;
  remindersGranted: boolean;
  events: AppleEventItem[];
  lists: { id: string; title: string }[];
  reminders: AppleReminderItem[];
}

export async function syncAppleCalendarAndReminders(dateStr: string): Promise<AppleSyncResult> {
  if (Platform.OS !== 'ios') {
    // Web / non-iOS preview fallback so desktop browser preview also displays realistic layout
    return {
      lists: [],
      calendarGranted: true,
      remindersGranted: true,
      events: [
        {
          id: 'demo-ev-1',
          title: '产品需求对齐会（电脑预览示例，iPhone 真机将直读系统日历）',
          start: '10:30',
          end: '11:30',
          startIso: `${dateStr}T10:30:00`,
          endIso: `${dateStr}T11:30:00`,
          durationMinutes: 60,
          all_day: false,
          location: '线上会议',
          calendar_title: '工作',
          color: '#3B82F6',
        },
        {
          id: 'demo-ev-2',
          title: '晚间恢复跑 / 拉伸放松',
          start: '19:30',
          end: '20:15',
          startIso: `${dateStr}T19:30:00`,
          endIso: `${dateStr}T20:15:00`,
          durationMinutes: 45,
          all_day: false,
          location: '附近公园',
          calendar_title: '个人',
          color: '#10B981',
        },
      ],
      reminders: [
        {
          id: 'demo-rem-1',
          title: '整理今日重点方案（iPhone 真机将直读苹果提醒事项）',
          due_date: '14:00',
          dueIso: `${dateStr}T14:00:00`,
          completed: false,
          priority: 1,
          notes: '在真机点击勾选会实时同步回系统「提醒事项」',
          list_title: '提醒事项',
        },
        {
          id: 'demo-rem-2',
          title: '早点休息把佳明身体电量充回 80+',
          due_date: '23:00',
          dueIso: `${dateStr}T23:00:00`,
          completed: false,
          priority: 5,
          notes: '昨晚 02:20 入睡，今晚争取 23:30 前入睡',
          list_title: '健康习惯',
        },
      ],
    };
  }

  const { start, end } = getDayBounds(dateStr);
  let calendarGranted = false;
  let remindersGranted = false;
  const events: AppleEventItem[] = [];
  const lists: AppleSyncResult["lists"] = [];
  const reminders: AppleReminderItem[] = [];

  // 1. Apple Calendar Events (EventKit)
  try {
    const calPerm = await Calendar.requestCalendarPermissionsAsync();
    calendarGranted = calPerm.granted;
    if (calendarGranted) {
      const eventCalendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      if (eventCalendars.length > 0) {
        const calMap = new Map(eventCalendars.map((c) => [c.id, c]));
        const calendarIds = eventCalendars.map((c) => c.id);
        const rawEvents = await Calendar.getEventsAsync(calendarIds, start, end);
        for (const ev of rawEvents) {
          const sDate = new Date(ev.startDate);
          const eDate = new Date(ev.endDate);
          const dur = Math.max(
            0,
            Math.round((eDate.getTime() - sDate.getTime()) / 60000)
          );
          const parentCal = calMap.get(ev.calendarId);
          events.push({
            id: ev.id,
            title: ev.title || '无标题日程',
            start: ev.allDay ? '全天' : toClock(sDate),
            end: ev.allDay ? '' : toClock(eDate),
            startIso: sDate.toISOString(),
            endIso: eDate.toISOString(),
            durationMinutes: dur,
            all_day: Boolean(ev.allDay),
            location: ev.location,
            calendar_title: parentCal?.title || '日历',
            color: parentCal?.color || '#3B82F6',
          });
        }
        events.sort((a, b) => a.startIso.localeCompare(b.startIso));
      }
    }
  } catch (err) {
    console.warn('Calendar sync warning:', err);
  }

  // 2. Apple Reminders (EventKit)
  try {
    const remPerm = await Calendar.requestRemindersPermissionsAsync();
    remindersGranted = remPerm.granted;
    if (remindersGranted) {
      const reminderCalendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.REMINDER);
      for (const rCal of reminderCalendars) {
        if (rCal.title === 'MyDaily 订阅管家') {
          continue;
        }
        lists.push({ id: rCal.id, title: rCal.title || '提醒事项' });
        const calReminders = await Calendar.getRemindersAsync([rCal.id], null, null, null);
        const seenIds = new Set<string>();

        for (const rem of calReminders) {
          const rid = rem.id || `${rCal.id}-${rem.title}`;
          if (seenIds.has(rid)) continue;
          seenIds.add(rid);

          let include = true;
          let dueClock: string | null = null;
          let dueIso: string | null = null;

          if (rem.dueDate) {
            const dDate = new Date(rem.dueDate);
            if (!Number.isNaN(dDate.getTime())) {
              dueIso = dDate.toISOString();
              const clock = toClock(dDate);
              if (clock !== '00:00') {
                dueClock = clock;
              }
            }
          }

          if (rem.completed) {
            // Only display completed reminders that were completed (or due) on the selected day
            const refRaw = rem.completionDate || rem.dueDate;
            if (!refRaw) {
              include = false;
            } else {
              const refTime = new Date(refRaw).getTime();
              if (Number.isNaN(refTime) || refTime < start.getTime() || refTime > end.getTime()) {
                include = false;
              }
            }
          } else if (rem.dueDate) {
            // Incomplete reminder scheduled specifically for a future date beyond selected day -> hide today
            const dueTime = new Date(rem.dueDate).getTime();
            if (!Number.isNaN(dueTime) && dueTime > end.getTime()) {
              include = false;
            }
          }

          if (include) {
            reminders.push({
              id: rid,
              calendarId: rCal.id,
              title: rem.title || '未命名待办',
              due_date: dueClock,
              dueIso,
              completed: Boolean(rem.completed),
              priority: 0,
              notes: rem.notes || null,
              list_id: rCal.id,
              list_title: rCal.title || '提醒事项',
            });
          }
        }
      }

      reminders.sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (a.due_date && !b.due_date) return -1;
        if (!a.due_date && b.due_date) return 1;
        return (a.due_date || '').localeCompare(b.due_date || '');
      });
    }
  } catch (err) {
    console.warn('Reminders sync warning:', err);
  }

  return {
    calendarGranted,
    remindersGranted,
    lists,
    events,
    reminders,
  };
}

export async function toggleAppleReminder(reminderId: string, nextCompleted: boolean): Promise<boolean> {
  if (Platform.OS !== 'ios' || reminderId.startsWith('demo-')) {
    return true;
  }
  const existing = await Calendar.getReminderAsync(reminderId);
  await Calendar.updateReminderAsync(reminderId, {
    title: existing.title,
    notes: existing.notes,
    location: existing.location,
    completed: nextCompleted,
    completionDate: nextCompleted ? new Date() : undefined,
  });
  return true;
}

export async function createAppleReminder(
  title: string,
  notes?: string,
  dueTimeHint?: string | null,
  dateStr?: string
): Promise<boolean> {
  if (Platform.OS !== 'ios') {
    return true;
  }
  const perm = await Calendar.requestRemindersPermissionsAsync();
  if (!perm.granted) {
    throw new Error('未授予苹果「提醒事项」权限，请在系统设置中开启');
  }
  const reminderCalendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.REMINDER);
  const writable = reminderCalendars.find((c) => c.allowsModifications) || reminderCalendars[0];
  if (!writable) {
    throw new Error('未找到可写入的提醒事项列表');
  }

  let dueDate: Date | undefined;
  if (dateStr && dueTimeHint && /^\d{1,2}:\d{2}$/.test(dueTimeHint)) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = dueTimeHint.split(':').map(Number);
    dueDate = new Date(y, m - 1, d, hh, mm, 0);
  } else if (dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    dueDate = new Date(y, m - 1, d, 9, 0, 0);
  }

  await Calendar.createReminderAsync(writable.id, {
    title: title.trim(),
    notes: notes?.trim() || undefined,
    dueDate,
  });
  return true;
}

export async function readMonthCalendar(month:string):Promise<{events:CalendarEvent[];granted:boolean}> {
  if(Platform.OS!=='ios')return {events:[],granted:false};
  const permission=await Calendar.requestCalendarPermissionsAsync();
  if(!permission.granted)return {events:[],granted:false};
  const [year,num]=month.split('-').map(Number);
  const calendars=await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  if(!calendars.length)return {events:[],granted:true};
  const events=await Calendar.getEventsAsync(calendars.map(c=>c.id),new Date(year,num-1,1),new Date(year,num,1));
  return {granted:true,events:events.map(e=>({id:e.id,title:e.title||'日历活动',
    start:new Date(e.startDate).toISOString(),end:new Date(e.endDate).toISOString(),location:e.location||''}))};
}
