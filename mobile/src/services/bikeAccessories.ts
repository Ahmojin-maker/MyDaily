import { parseGearPriceInput, validGearPrice } from "./gearPricing";

export const BIKE_ACCESSORIES_KEY = "mydaily.bikeAccessories.v1";

export type BikeAccessoryCategory = "replacement" | "accessory";

export type BikeAccessory = {
  id: string;
  name: string;
  category: BikeAccessoryCategory;
  costCents: number | null;
  date: string | null;
  note: string;
};

export type BikeAccessoriesMap = Record<string, BikeAccessory[]>;

export const BIKE_REPLACEMENT_PRESETS = [
  "内胎",
  "外胎",
  "后拨",
  "链条",
  "刹车皮",
  "把带",
] as const;

export const BIKE_ACCESSORY_PRESETS = [
  "码表",
  "码表架",
  "前灯",
  "尾灯",
  "水壶架",
  "锁踏",
] as const;

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseBikeAccessories(raw: string | null): BikeAccessoriesMap {
  if (raw === null) return {};
  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("自行车配件数据格式错误");
  }
  const result: BikeAccessoriesMap = {};
  for (const [bikeId, list] of Object.entries(value)) {
    if (!bikeId || !Array.isArray(list)) {
      throw new Error("自行车配件数据格式错误");
    }
    const seen = new Set<string>();
    const parsedList: BikeAccessory[] = [];
    for (const item of list as unknown[]) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new Error("自行车配件记录格式错误，未覆盖本机记录");
      }
      const row = item as Record<string, unknown>;
      if (
        typeof row.id !== "string" ||
        !row.id ||
        seen.has(row.id) ||
        typeof row.name !== "string" ||
        !row.name.trim() ||
        row.name.length > 60 ||
        (row.category !== "replacement" && row.category !== "accessory") ||
        (row.costCents !== null && !validGearPrice(row.costCents)) ||
        (row.date !== null &&
          (typeof row.date !== "string" || !isValidIsoDate(row.date))) ||
        typeof row.note !== "string" ||
        row.note.length > 200
      ) {
        throw new Error("自行车配件记录格式错误，未覆盖本机记录");
      }
      seen.add(row.id);
      parsedList.push({
        id: row.id,
        name: row.name,
        category: row.category,
        costCents: row.costCents,
        date: row.date,
        note: row.note,
      });
    }
    result[bikeId] = parsedList;
  }
  return result;
}

export function bikeAccessoryInput(params: {
  id: string;
  name: string;
  category: BikeAccessoryCategory;
  cost: string;
  date: string;
  note: string;
}): BikeAccessory {
  const trimmedName = params.name.trim();
  if (!trimmedName || trimmedName.length > 60) {
    throw new Error("请输入配件名称，最多 60 字");
  }
  if (params.category !== "replacement" && params.category !== "accessory") {
    throw new Error("请选择正确的配件分类");
  }
  const costCents = parseGearPriceInput(params.cost);
  const trimmedDate = params.date.trim();
  if (trimmedDate && !isValidIsoDate(trimmedDate)) {
    throw new Error("日期请填写 YYYY-MM-DD 格式，或留空");
  }
  const trimmedNote = params.note.trim();
  if (trimmedNote.length > 200) {
    throw new Error("备注最多 200 字");
  }
  return {
    id: params.id,
    name: trimmedName,
    category: params.category,
    costCents,
    date: trimmedDate || null,
    note: trimmedNote,
  };
}

export function upsertBikeAccessory(
  map: BikeAccessoriesMap,
  bikeId: string,
  entry: BikeAccessory,
): BikeAccessoriesMap {
  if (!bikeId) throw new Error("缺少自行车标识");
  const current = map[bikeId] ?? [];
  const exists = current.some((row) => row.id === entry.id);
  const nextList = exists
    ? current.map((row) => (row.id === entry.id ? entry : row))
    : [entry, ...current];
  return { ...map, [bikeId]: nextList };
}

export function removeBikeAccessory(
  map: BikeAccessoriesMap,
  bikeId: string,
  accessoryId: string,
): BikeAccessoriesMap {
  const current = map[bikeId] ?? [];
  const nextList = current.filter((row) => row.id !== accessoryId);
  const next = { ...map };
  if (nextList.length === 0) delete next[bikeId];
  else next[bikeId] = nextList;
  return next;
}

export function bikeAccessoriesSummary(items: BikeAccessory[]): {
  totalCount: number;
  replacementCount: number;
  accessoryCount: number;
  totalCostCents: number;
  pricedCount: number;
} {
  let replacementCount = 0;
  let accessoryCount = 0;
  let totalCostCents = 0;
  let pricedCount = 0;
  for (const item of items) {
    if (item.category === "replacement") replacementCount += 1;
    else accessoryCount += 1;
    if (item.costCents !== null) {
      totalCostCents += item.costCents;
      pricedCount += 1;
    }
  }
  return {
    totalCount: items.length,
    replacementCount,
    accessoryCount,
    totalCostCents,
    pricedCount,
  };
}
