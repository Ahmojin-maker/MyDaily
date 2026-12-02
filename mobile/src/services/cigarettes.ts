export const CIGARETTES_KEY = "mydaily.cigarettes.v1";
export type Cigarette = { id: string; name: string; remaining: number; priceCents: number | null; tarMg: number | null };
export function parseCigarettes(raw: string | null): Cigarette[] {
  if (raw === null) return [];
  const data = JSON.parse(raw);
  const ids = new Set<string>();
  if (!Array.isArray(data)) throw new Error("香烟数据格式错误");
  for (const row of data) {
    if (!row || typeof row.id !== "string" || !row.id || ids.has(row.id) ||
      typeof row.name !== "string" || !row.name.trim() || row.name.length > 80 ||
      !Number.isSafeInteger(row.remaining) || row.remaining < 0 || row.remaining > 1000000 ||
      (row.priceCents !== null && (!Number.isSafeInteger(row.priceCents) || row.priceCents < 0 || row.priceCents > 100000000)) ||
      (row.tarMg !== null && (typeof row.tarMg !== "number" || !Number.isFinite(row.tarMg) || row.tarMg < 0 || row.tarMg > 1000)))
      throw new Error("香烟数据格式错误，未覆盖本机记录");
    ids.add(row.id);
  }
  return data;
}
export function cigaretteInput(id: string, name: string, remaining: string, price: string, tar: string): Cigarette {
  const count = remaining.trim();
  if (!name.trim() || name.trim().length > 80) throw new Error("请输入名称，最多 80 字");
  if (!/^\d+$/.test(count) || Number(count) > 1000000) throw new Error("剩余根数须为 0 到 1,000,000 的整数");
  const decimal = (text: string, max: number, label: string) => {
    if (!text.trim()) return null;
    const value = text.trim().replace(",", ".");
    if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) > max) throw new Error(`${label}须为有效非负数字，最多两位小数`);
    return Number(value);
  };
  const amount = decimal(price, 1000000, "价格");
  return { id, name: name.trim(), remaining: Number(count), priceCents: amount === null ? null : Math.round(amount * 100), tarMg: decimal(tar, 1000, "每支焦油含量") };
}

// Both smoking and giving away one cigarette use the same stock deduction.
export function deductCigarette(rows: Cigarette[], id: string): Cigarette[] {
  if (!rows.some(row => row.id === id)) throw new Error("这条香烟记录已不存在，请刷新后重试");
  return rows.map(row => row.id === id ? { ...row, remaining: Math.max(0, row.remaining - 1) } : row);
}
