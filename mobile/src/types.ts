export interface GarminSleep {
  duration_seconds: number | null;
  duration_text: string | null;
  sleep_start: string | null;
  wake_time: string | null;
  score: number | null;
  qualifier: string | null;
  deep_seconds: number | null;
  light_seconds: number | null;
  rem_seconds: number | null;
  awake_seconds: number | null;
}

export interface GarminBodyBattery {
  current: number | null;
  highest: number | null;
  lowest: number | null;
  charged: number | null;
  drained: number | null;
  average_stress: number | null;
  max_stress: number | null;
  sparkline: number[];
}

export interface GarminHeart {
  resting_hr: number | null;
  latest_hr: number | null;
  min_hr: number | null;
  max_hr: number | null;
  abnormal_hr_alerts: number;
  hrv_last_night_avg: number | null;
  hrv_weekly_avg: number | null;
  hrv_status: string | null;
}

export interface GarminActivity {
  steps: number | null;
  step_goal: number | null;
  distance_meters: number | null;
  active_kcal: number | null;
  total_kcal: number | null;
  moderate_intensity_minutes: number | null;
  vigorous_intensity_minutes: number | null;
}

export interface GarminOvernightMetric {
  type: string;
  label: string;
  unit: string;
  value: number | null;
  value_text: string;
  baseline_low: number | null;
  baseline_high: number | null;
  baseline_text: string;
  status: 'IN_RANGE' | 'BELOW' | 'ABOVE' | 'UNKNOWN' | string;
  status_text: string;
  is_outlier: boolean;
}

export interface GarminOvernightStatus {
  monitored_count: number;
  in_range_count: number;
  outliers_count: number;
  all_in_range: boolean;
  readiness_score: number | null;
  readiness_level_text: string | null;
  sleep_bb_change: number | null;
  tonight_sleep_need_text: string | null;
  metrics: GarminOvernightMetric[];
}

export interface GarminDailyData {
  date: string;
  fetched_at: string;
  full_name?: string | null;
  from_cache?: boolean;
  sync_warning?: string;
  sleep: GarminSleep;
  body_battery: GarminBodyBattery;
  heart: GarminHeart;
  activity: GarminActivity;
  overnight_status?: GarminOvernightStatus;
}

export interface AppleEventItem {
  id: string;
  title: string;
  start: string; // HH:MM
  end: string;   // HH:MM
  startIso: string;
  endIso: string;
  durationMinutes: number;
  all_day: boolean;
  location?: string | null;
  calendar_title?: string;
  color?: string;
}

export interface AppleReminderItem {
  id: string;
  calendarId?: string;
  title: string;
  due_date?: string | null; // HH:MM or null
  dueIso?: string | null;
  completed: boolean;
  priority: number;
  notes?: string | null;
  list_title?: string;
}

export interface VoiceActionItem {
  title: string;
  due_time_hint?: string | null;
}

export interface VoiceNoteItem {
  id: string;
  date: string;
  created_time: string;
  duration_seconds: number;
  analyzed: boolean;
  title: string;
  transcript: string;
  action_items: VoiceActionItem[];
  audio_file: string;
}

export interface DailyBriefData {
  source: 'gemini' | 'rule_engine';
  headline: string;
  advice: string;
  highlight_overview: string;
  generated_at: string;
  ai_error?: string;
}
