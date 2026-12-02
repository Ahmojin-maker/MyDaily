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
  nap_minutes?: number;
  naps?: { duration_minutes: number; start_time: string }[];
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
  latest_hr_at?: string | null;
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
  sedentary_hours?: number | null;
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

export interface GarminHrZone {
  zone: number;
  label: string;
  low_bpm: number | null;
  seconds: number;
  duration_text: string;
  percent: number;
}

export interface GarminStrengthSet {
  set_no: number;
  exercise: string;
  weight_kg: number | null;
  reps: number | null;
}

export interface GarminWorkoutItem {
  id: string;
  name: string;
  type_key: string;
  category_cn: string;
  date: string;
  start_time: string;
  duration_minutes: number;
  duration_seconds?: number;
  duration_text: string;
  distance_km: number | null;
  pace_text: string | null;
  calories: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  total_sets: number | null;
  total_reps: number | null;
  aerobic_effect: number | null;
  training_load: number | null;
  vo2max: number | null;
  summary_line: string;
  hr_zones?: GarminHrZone[];
  strength_sets?: GarminStrengthSet[];
}

export interface GarminBodySummary {
  weight_kg: number | null;
  weight_date: string | null;
  bmi: number | null;
  target_bmi: number | null;
  fitness_age: number | null;
  chronological_age: number | null;
  vo2max: number | null;
  bmr_kcal: number | null;
  active_kcal: number | null;
  total_kcal: number | null;
  fat_loss_intake_target_kcal: number | null;
  sedentary_hours: number | null;
}

export interface GarminTrainingRecovery {
  live_readiness_score: number | null;
  live_readiness_level: string | null;
  recovery_hours: number | null;
  acute_load: number | null;
  load_feedback: string | null;
}

export interface GarminRacePredictions {
  time_5k: string | null;
  time_10k: string | null;
  time_half: string | null;
  time_full: string | null;
}

export interface GarminHydration {
  intake_ml: number;
  goal_ml: number;
  sweat_loss_ml: number;
}

export interface GarminGearItem {
  sport?: 'running' | 'cycling' | null;
  image_uri?: string;
  dominant_color?: string;
  uuid: string;
  name: string;
  type: string;
  distance_km: number;
  max_km: number | null;
  percent_used: number | null;
  activities_count: number;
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
  body?: GarminBodySummary;
  training_recovery?: GarminTrainingRecovery;
  race_predictions?: GarminRacePredictions;
  hydration?: GarminHydration;
  gear?: GarminGearItem[];
  today_workouts?: GarminWorkoutItem[];
  recent_workouts?: GarminWorkoutItem[];
}

export interface AppleEventItem {
  id: string;
  title: string;
  start: string;
  end: string;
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
  due_date?: string | null;
  dueIso?: string | null;
  completed: boolean;
  priority: number;
  notes?: string | null;
  list_id?: string;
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

export interface AiQuotaInfo {
  date: string;
  used: number;
  limit: number;
  remaining: number;
  exhausted: boolean;
}

export interface GarminWorkoutSplit {
  lap_no: number;
  distance_km: number;
  duration_sec: number;
  pace_sec: number | null;
  pace_text: string;
  avg_hr: number | null;
  max_hr: number | null;
  cadence: number | null;
  cycling_cadence?: number | null;
  speed_kmh?: number | null;
  stride_cm: number | null;
  gct_ms: number | null;
  vert_osc_cm: number | null;
  elev_gain: number;
  power_w: number | null;
}

export interface GarminWorkoutDetail {
  strength_summary?: Pick<StrengthWorkout, "volume_kg" | "muscle_sets" | "muscle_regions" | "muscle_volumes" | "region_volumes" | "sets_available" | "unweighted_sets">;
  id: string;
  name: string;
  type_key: string;
  start_time_local: string;
  overview: {
    distance_km: number;
    duration_text: string;
    moving_duration_text: string;
    avg_speed_kmh?: number | null;
    moving_speed_kmh?: number | null;
    max_speed_kmh?: number | null;
    avg_pace: string | null;
    moving_pace: string | null;
    max_pace: string | null;
    calories: number | null;
    avg_hr: number | null;
    max_hr: number | null;
    min_hr: number | null;
    elevation_gain: number | null;
    elevation_loss: number | null;
    min_elevation: number | null;
    max_elevation: number | null;
    steps: number | null;
    water_estimated_ml: number | null;
    bb_drain: number | null;
    avg_temp_c: number | null;
  };
  training_effect: {
    label_cn: string;
    aerobic: number | null;
    aerobic_desc: string;
    anaerobic: number | null;
    anaerobic_desc: string;
    training_load: number | null;
  };
  running_dynamics: {
    cycling_cadence?: number | null;
    avg_cadence_spm: number | null;
    overall_cadence_spm: number | null;
    max_cadence_spm: number | null;
    stride_length_cm: number | null;
    ground_contact_time_ms: number | null;
    vertical_oscillation_cm: number | null;
    vertical_ratio_pct: number | null;
    avg_power_w: number | null;
    max_power_w: number | null;
    norm_power_w: number | null;
  };
  route: {
    has_gps: boolean;
    region: {
      latitude: number;
      longitude: number;
      latitudeDelta: number;
      longitudeDelta: number;
    } | null;
    coordinates: { latitude: number; longitude: number }[];
  };
  splits_source?: string;
  split_warning?: string | null;
  split_time_basis?: string | null;
  splits: GarminWorkoutSplit[];
  hr_zones: GarminHrZone[];
  strength_sets: GarminStrengthSet[];
  charts: {
    x_ticks: string[];
    heart_rate: number[];
    pace_sec: number[];
    speed_kmh?: number[];
    elevation_m: number[];
  };
}

export type SubscriptionCategory =
  | 'cloud'
  | 'ai'
  | 'learning'
  | 'social'
  | 'music_video'
  | 'game'
  | 'fitness'
  | 'other';

export type BillingCycle = 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'yearly' | 'custom' | 'lifetime';

export type SubscriptionCurrency = 'CNY' | 'USD' | 'HKD' | 'JPY';

export interface RunningWeekDayItem {
  label: string;
  date: string;
  km: number;
  runs_count: number;
  is_today: boolean;
}

export interface RunningMonthRunItem extends GarminWorkoutItem {
  city?: string | null;
}

export interface RunningMonthSummary {
  month: string; // YYYY-MM
  year: number;
  month_num: number;
  first_weekday: number; // 0 = Mon .. 6 = Sun
  days_in_month: number;
  total_km: number;
  runs_count: number;
  active_days: number;
  total_hours: number;
  duration_text: string;
  avg_speed?: number;
  avg_pace: string;
  total_calories: number;
  longest_km: number;
  daily_map: Record<string, { km: number; count: number }>;
  runs: RunningMonthRunItem[];
}

export interface RunningCityFootprint {
  city: string;
  country: string;
  runs_count: number;
  total_km: number;
  longest_km: number;
  first_date: string;
  latest_date: string;
  stamp_month: string;
  latitude: number;
  longitude: number;
  raw_lat: number;
  run_ids?: string[];
  featured_runs: RunningMonthRunItem[];
}

export interface GarminRunningHubData {
  records?: { label: string; result: string; activity_id: string }[];
  fetched_at: string;
  profile: {
    runner_name: string;
    total_km: number;
    total_hours: number;
    total_runs: number;
    gps_runs_count: number;
    cities_count: number;
    countries_count: number;
    years_span: number;
  };
  this_week: {
    week_start: string;
    week_end: string;
    total_km: number;
    runs_count: number;
    days: RunningWeekDayItem[];
  };
  months: RunningMonthSummary[];
  footprint: {
    headline: string;
    story_line_1: string;
    story_line_2: string;
    cities: RunningCityFootprint[];
  };
}

export interface SubscriptionItem {
  id: string;
  icloudReminderId?: string | null;
  name: string;
  price: number;
  priceUnknown?: boolean;
  initialPrice?: {price: number; unknown?: boolean; currency: SubscriptionCurrency; shareCount: number};
  endDate?: string;
  renewals?: {id: string; date: string; price: number; currency: SubscriptionCurrency; shareCount: number}[];
  currency: SubscriptionCurrency;
  cycle: BillingCycle;
  cycleCount?: number;
  cycleUnit?: 'month' | 'year';
  shareCount?: number; // Total participants including yourself; absent means solo.
  startDate: string; // YYYY-MM-DD
  remindDaysBefore: number;
  category: SubscriptionCategory;
  notes?: string;
}

export interface DailyBriefData {
  source: 'gemini' | 'rule_engine';
  headline: string;
  advice: string;
  highlight_overview: string;
  generated_at: string;
  ai_error?: string;
  quota?: AiQuotaInfo;
}

export interface StrengthWorkout extends GarminWorkoutItem {
  duration_seconds?: number;
  volume_kg?: number | null;
  muscle_sets?: Record<string, number>;
  muscle_regions?: Record<string, number>;
  muscle_volumes?: Record<string, number>;
  region_volumes?: Record<string, number>;
  unweighted_sets?: number;
  sets_available?: boolean;
}

export interface GarminStrengthHubData {
  records?: {id:string; name:string; weight_kg:number; reps:number; activity_id:string; date:string}[];
  sets_missing?: number;
  week_days?: {date:string; minutes:number}[];
  count: number;
  total_hours: number;
  total_calories: number;
  week_count: number;
  week_duration: string;
  months: {month:string;count:number;duration_text:string;calories:number;workouts:StrengthWorkout[]}[];
}

export interface ActivityCalendarWorkout extends GarminWorkoutItem {
  duration_seconds?: number;
  sport: 'running' | 'cycling' | 'strength' | 'other';
  volume_kg?: number | null;
  sets_available?: boolean;
  location?: string;
}
export interface ActivityCalendarData { month:string; workouts: ActivityCalendarWorkout[]; }
export interface CalendarEvent { id:string; title:string; start:string; end:string; location:string; allDay?:boolean; planned?:boolean; }
