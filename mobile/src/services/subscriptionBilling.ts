import type {
  BillingCycle,
  SubscriptionCurrency,
  SubscriptionItem,
} from "../types";
export const CYCLE_META: Record<
  BillingCycle,
  { label: string; monthlyFactor: number }
> = {
  weekly: { label: "每周", monthlyFactor: 52 / 12 },
  monthly: { label: "每月", monthlyFactor: 1 },
  quarterly: { label: "每季度", monthlyFactor: 1 / 3 },
  semiannual: { label: "每半年", monthlyFactor: 1 / 6 },
  yearly: { label: "每年", monthlyFactor: 1 / 12 },
  custom: { label: "自定义月／年", monthlyFactor: 0 },
  lifetime: { label: "买断", monthlyFactor: 0 },
};
export const CURRENCY_META: Record<
  SubscriptionCurrency,
  { symbol: string; toCny: number }
> = {
  CNY: { symbol: "¥", toCny: 1 },
  USD: { symbol: "$", toCny: 7.25 },
  HKD: { symbol: "HK$", toCny: 0.93 },
  JPY: { symbol: "JP¥", toCny: 0.048 },
};
type Options = Pick<
  SubscriptionItem,
  "cycleCount" | "cycleUnit" | "endDate" | "renewals"
>;
export function validStartDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return (
    y >= 1900 &&
    y <= 9999 &&
    date.getFullYear() === y &&
    date.getMonth() === m - 1 &&
    date.getDate() === d
  );
}
export function validCustomCycle(options: Options) {
  return (
    Number.isInteger(options.cycleCount) &&
    options.cycleCount! >= 1 &&
    options.cycleCount! <= 999 &&
    (options.cycleUnit === "month" || options.cycleUnit === "year")
  );
}
export function cycleMonths(cycle: BillingCycle, options: Options = {}) {
  if (cycle === "custom")
    return validCustomCycle(options)
      ? options.cycleCount! * (options.cycleUnit === "year" ? 12 : 1)
      : 1;
  return cycle === "monthly"
    ? 1
    : cycle === "quarterly"
      ? 3
      : cycle === "semiannual"
        ? 6
        : 12;
}
export function cycleLabel(item: Pick<SubscriptionItem, "cycle"> & Options) {
  return item.cycle === "custom"
    ? `每 ${item.cycleCount ?? 1} ${item.cycleUnit === "year" ? "年" : "月"}`
    : (CYCLE_META[item.cycle]?.label ?? "每月");
}
function clamped(year: number, month: number, day: number, extra: number) {
  const first = new Date(year, month + extra, 1, 9, 30);
  return new Date(
    first.getFullYear(),
    first.getMonth(),
    Math.min(
      day,
      new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(),
    ),
    9,
    30,
  );
}
const civil = (date: Date) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
export function computeNextBilling(
  start: string,
  cycle: BillingCycle,
  options: Options = {},
  now = new Date(),
): { nextDate: Date | null; nextDateStr: string; daysRemaining: number } {
  if (options.endDate) {
    if (!validStartDate(options.endDate))
      return {
        nextDate: null,
        nextDateStr: "结束日期无效",
        daysRemaining: Infinity,
      };
    const date = new Date(options.endDate + "T09:30:00");
    const remaining = Math.round((civil(date) - civil(now)) / 86400000);
    return {
      nextDate: remaining >= 0 ? date : null,
      nextDateStr: options.endDate,
      daysRemaining: remaining,
    };
  }
  if (cycle === "lifetime")
    return { nextDate: null, nextDateStr: "", daysRemaining: Infinity };
  const lastPayment = options.renewals
    ?.slice()
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (lastPayment) start = lastPayment.date;
  if (!validStartDate(start))
    return {
      nextDate: null,
      nextDateStr: "起始日期未知",
      daysRemaining: Infinity,
    };
  const [y, m, d] = start.split("-").map(Number);
  const today = civil(now);
  let candidate = new Date(y, m - 1, d, 9, 30);
  if (civil(candidate) < today || lastPayment) {
    if (cycle === "weekly")
      candidate.setDate(
        d +
          Math.max(
            lastPayment ? 1 : 0,
            Math.ceil((today - civil(candidate)) / 86400000 / 7),
          ) *
            7,
      );
    else {
      const step = cycleMonths(cycle, options);
      let count = Math.max(
        lastPayment ? 1 : 0,
        Math.floor(
          ((now.getFullYear() - y) * 12 + now.getMonth() - (m - 1)) / step,
        ),
      );
      candidate = clamped(y, m - 1, d, count * step);
      if (civil(candidate) < today)
        candidate = clamped(y, m - 1, d, ++count * step);
    }
  }
  return {
    nextDate: candidate,
    nextDateStr: `${candidate.getFullYear()}-${String(candidate.getMonth() + 1).padStart(2, "0")}-${String(candidate.getDate()).padStart(2, "0")}`,
    daysRemaining: Math.round((civil(candidate) - today) / 86400000),
  };
}
type SharingOptions = Pick<SubscriptionItem, "shareCount">;
export function validShareCount(item: SharingOptions) {
  return (
    item.shareCount === undefined ||
    (Number.isInteger(item.shareCount) &&
      item.shareCount >= 1 &&
      item.shareCount <= 999)
  );
}
export function participantCount(item: SharingOptions) {
  return validShareCount(item) ? (item.shareCount ?? 1) : 1;
}
export function personalPrice(
  item: Pick<SubscriptionItem, "price" | "shareCount">,
) {
  return item.price / participantCount(item);
}
export function toMonthlyCny(item: SubscriptionItem) {
  if (
    item.cycle === "lifetime" ||
    item.priceUnknown ||
    (item.endDate && item.endDate <= localDate(new Date()))
  )
    return 0;
  const price =
    personalPrice(item) * (CURRENCY_META[item.currency]?.toCny ?? 1);
  return item.cycle === "weekly"
    ? (price * 52) / 12
    : price / cycleMonths(item.cycle, item);
}
export function lifetimeAverage(
  item: Pick<
    SubscriptionItem,
    "price" | "startDate" | "shareCount" | "priceUnknown" | "endDate"
  >,
  now = new Date(),
) {
  if (item.priceUnknown || !validStartDate(item.startDate)) return null;
  if (
    item.endDate &&
    validStartDate(item.endDate) &&
    item.endDate < localDate(now)
  )
    now = new Date(item.endDate + "T12:00:00");
  const [y, m, d] = item.startDate.split("-").map(Number);
  const days = (civil(now) - Date.UTC(y, m - 1, d)) / 86400000;
  if (days < 0) return null;
  return personalPrice(item) / Math.max(1, days / (365.25 / 12));
}

function localDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function subscriptionDays(start: string, end?: string): number | null {
  if (!validStartDate(start) || !end || !validStartDate(end) || end < start)
    return null;
  return (
    Math.round(
      (civil(new Date(end + "T12:00:00")) -
        civil(new Date(start + "T12:00:00"))) /
        86400000,
    ) + 1
  );
}
export function validSubscriptionDetails(item: SubscriptionItem) {
  return (
    (!item.startDate || validStartDate(item.startDate)) &&
    (!item.endDate ||
      (validStartDate(item.endDate) &&
        (!item.startDate || item.endDate >= item.startDate))) &&
    Number.isFinite(item.price) &&
    item.price >= 0 &&
    (item.priceUnknown === undefined ||
      typeof item.priceUnknown === "boolean") &&
    (!item.initialPrice ||
      (Number.isFinite(item.initialPrice.price) &&
        item.initialPrice.price >= 0 &&
        CURRENCY_META[item.initialPrice.currency] &&
        validShareCount(item.initialPrice))) &&
    (!item.renewals ||
      (Array.isArray(item.renewals) &&
        item.renewals.every(
          (r) =>
            r &&
            typeof r.id === "string" &&
            validStartDate(r.date) &&
            (!item.startDate || r.date >= item.startDate) &&
            (!item.endDate || r.date < item.endDate) &&
            Number.isFinite(r.price) &&
            r.price >= 0 &&
            CURRENCY_META[r.currency] &&
            validShareCount(r),
        )))
  );
}
