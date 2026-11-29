import * as SecureStore from 'expo-secure-store';
import { getServerUrl, getApiToken } from './api';

export async function xunjiServer() {
  const base = await getServerUrl();
  if (!base.startsWith('https://')) throw new Error('训记连接需要 HTTPS 后端');
  return base;
}

export async function agentToken(skill?: string) {
  const base = await xunjiServer();
  const storageKey =
    'xunji.agent.' + encodeURIComponent(base).replace(/[^a-zA-Z0-9._-]/g, '_');
  const secure = await SecureStore.isAvailableAsync();
  const saved = secure ? await SecureStore.getItemAsync(storageKey) : null;
  let keys: Record<string, string> | undefined;
  if (skill) {
    keys = {};
    const endpoints = {
      diet: 'https://eatings.xunjiapp.cn/open/food/query_gzip',
      search: 'https://api.xunjiapp.cn/open_agent/food/search_gzip',
      training: 'https://trains.xunjiapp.cn/api_trains_for_llm_v2',
      body: 'https://api.xunjiapp.cn/open/body/query_gzip',
      templates:
        'https://trains.xunjiapp.cn/api_agent_templates_sync_for_llm_v2',
    };
    for (const [name, url] of Object.entries(endpoints)) {
      const header = skill
        .split('POST ' + url)[1]
        ?.match(/^\s*Authorization:\s*Bearer\s+([^\s`<>]+)/i);
      if (!header) throw new Error('请从训记导入包含授权信息的完整 Skill');
      keys[name] = header[1];
    }
  }
  if (!keys && saved) return saved;
  const response = await fetch(
    base + '/api/xunji/' + (keys ? 'connect' : 'connection'),
    {
      method: keys ? 'POST' : 'GET',
      headers: {
        'X-API-Token': await getApiToken(),
        'Content-Type': 'application/json',
      },
      body: keys ? JSON.stringify(keys) : undefined,
    },
  );
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? '请先导入训记 Skill'
        : '无法获取连接，请检查已保存的后端地址和访问口令',
    );
  const { token } = await response.json();
  if (typeof token !== 'string' || !token) throw new Error('连接响应无效');
  if (secure) await SecureStore.setItemAsync(storageKey, token);
  return token;
}

export async function searchXunjiFoods(keyword: string) {
  const base = await xunjiServer();
  const response = await fetch(
    base + '/agent/v1/foods?keyword=' + encodeURIComponent(keyword),
    {
      headers: { Authorization: 'Bearer ' + (await agentToken()) },
    },
  );
  if (!response.ok)
    throw new Error(
      response.status === 429
        ? '训记搜索限频，请稍后再试'
        : '训记查询失败，请在设置中检查连接',
    );
  const result = await response.json();
  const found: {
    id: string;
    uniquekey?: string;
    name: string;
    kcal: number;
    fat: number;
    carb: number;
    protein: number;
  }[] = [];
  for (const row of result.foods ?? []) {
    const values = ['cal', 'fat', 'carb', 'protein'].map((k) => row.ntr?.[k]);
    if (
      !row.name ||
      values.some((v) => v == null || v === '' || !Number.isFinite(Number(v)))
    )
      continue;
    const [kcal, fat, carb, protein] = values.map(Number);
    found.push({
      uniquekey: row.uniquekey || undefined,
      id: 'xunji-' + (row.uniquekey || row.id || row.name),
      name: row.name,
      kcal,
      fat,
      carb,
      protein,
    });
  }
  return found;
}
