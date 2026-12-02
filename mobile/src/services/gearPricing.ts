export const GEAR_PRICES_KEY = "mydaily.gearPrices.v1";
export type GearPrices = Record<string, number>; // Integer CNY cents, keyed by Garmin gear UUID.
export function validGearPrice(cents: unknown): cents is number {
  return (
    typeof cents === "number" &&
    Number.isSafeInteger(cents) &&
    cents >= 0 &&
    cents <= 100_000_000
  );
}
export function parseGearPrices(raw: string | null): GearPrices {
  if (raw === null) return {};
  const value = JSON.parse(raw);
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.entries(value).some(([id, cents]) => !id || !validGearPrice(cents))
  )
    throw new Error("装备价格数据格式错误");
  return value;
}
export function parseGearPriceInput(input: string): number | null {
  const text = input.trim().replace(",", ".");
  if (!text) return null;
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text))
    throw new Error("请填写有效价格，最多保留两位小数；留空可清除价格");
  const cents = Math.round(Number(text) * 100);
  if (!validGearPrice(cents)) throw new Error("价格须在 0 到 1,000,000 元之间");
  return cents;
}
export function gearCostPerKm(
  cents: number | undefined,
  distanceKm: number,
): number | null {
  if (!validGearPrice(cents) || !Number.isFinite(distanceKm) || distanceKm <= 0)
    return null;
  return cents / 100 / distanceKm;
}
