import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { File } from 'expo-file-system';
import {
  AESEncryptionKey,
  AESSealedData,
  aesEncryptAsync,
  aesDecryptAsync,
  randomUUID,
} from 'expo-crypto';
import {
  mergeRecords,
  parseSnapshot,
  type RecordMap,
  type Snapshot,
} from './cloudData';
import {
  folderNames,
  pickFolder,
  readText,
  restoreFolder,
  writeText,
  type FolderAccess,
} from './cloudFolder';
import Storage, {
  getSyncSnapshot,
  setSyncScheduler,
  syncSnapshot,
} from './syncedStorage';
const CONFIG = 'mydaily.sync.folder.v1';
const MANIFEST = 'mydaily-sync-v1.json';
const CHECK = 'MyDaily encrypted sync v1';
type Config = { access: FolderAccess; vault: string };
type Manifest = {
  format: 'MyDailyVault';
  version: 1;
  vault: string;
  check: string;
};
export type SyncStatus = {
  state: 'unconfigured' | 'authorization' | 'syncing' | 'saved' | 'error';
  message: string;
  lastSync?: string;
  records?: number;
};
let status: SyncStatus = {
  state: 'unconfigured',
  message: '请选择 iCloud 云盘中的私人文件夹',
};
let session: { config: Config; key: AESEncryptionKey } | null = null;
let running: Promise<void> | null = null;
let configuring = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let consumers = 0;
const listeners = new Set<(value: SyncStatus) => void>();
function update(value: SyncStatus) {
  status = value;
  for (const fn of listeners) fn(value);
}
export function getCloudStatus() {
  return status;
}
export function subscribeCloud(fn: (value: SyncStatus) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
const secureKey = (vault: string) => 'mydaily.sync.key.' + vault;
export async function savedSyncKey() {
  return session ? await session.key.encoded('hex') : '';
}
async function seal(value: string, key: AESEncryptionKey) {
  const encrypted = await aesEncryptAsync(new TextEncoder().encode(value), key);
  return encrypted.combined('base64');
}
async function unseal(value: string, key: AESEncryptionKey) {
  return new TextDecoder().decode(
    await aesDecryptAsync(AESSealedData.fromCombined(value), key),
  );
}
function manifest(raw: string): Manifest {
  const value = JSON.parse(raw);
  if (
    value?.format !== 'MyDailyVault' ||
    value.version !== 1 ||
    typeof value.vault !== 'string' ||
    !/^[a-f0-9-]{36}$/.test(value.vault) ||
    typeof value.check !== 'string'
  )
    throw new Error('同步目录标识不支持，请勿覆盖原文件');
  return value;
}
async function folderOperation<T>(
  operation: Promise<T>,
  stage: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                `${stage}超时，请检查 iCloud 云盘文件是否下载完成后重试`,
              ),
            ),
          25000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export async function connectCloud(syncKey: string) {
  if (configuring) return;
  configuring = true;
  let stage = '选择文件夹';
  try {
    update({
      ...status,
      state: 'authorization',
      message: '请在 iCloud 云盘中进入目标目录，再点右上角「打开」',
    });
    if (running) await running;
    if (Platform.OS !== 'ios')
      throw new Error('请在 iPhone / iPad 中选择 iCloud 云盘');
    const access = await pickFolder();
    stage = '读取文件夹';
    update({
      ...status,
      state: 'syncing',
      message: '已选择文件夹，正在读取同步标识…',
    });
    const raw = await folderOperation(readText(access, MANIFEST), stage);
    const existing = raw ? manifest(raw) : null;
    if (syncKey && !/^[a-fA-F0-9]{64}$/.test(syncKey.trim()))
      throw new Error('同步密钥应为 64 位十六进制字符');
    const stored = existing
      ? await SecureStore.getItemAsync(secureKey(existing.vault))
      : null;
    if (existing && !syncKey.trim() && !stored)
      throw new Error(
        '这是已有同步目录，请先粘贴另一台设备上的同步密钥，再选择此文件夹',
      );
    const key = syncKey.trim()
      ? await AESEncryptionKey.import(syncKey.trim(), 'hex')
      : stored
        ? await AESEncryptionKey.import(stored, 'hex')
        : await AESEncryptionKey.generate();
    if (existing && (await unseal(existing.check, key)) !== CHECK)
      throw new Error('同步密钥不匹配');
    const vault = existing?.vault ?? randomUUID();
    stage = '保存同步密钥';
    await SecureStore.setItemAsync(secureKey(vault), await key.encoded('hex'));
    stage = '写入同步标识';
    if (!existing)
      await folderOperation(
        writeText(
          access,
          MANIFEST,
          JSON.stringify({
            format: 'MyDailyVault',
            version: 1,
            vault,
            check: await seal(CHECK, key),
          }),
        ),
        stage,
      );
    stage = '保存连接';
    const config = { access, vault };
    await AsyncStorage.setItem(CONFIG, JSON.stringify(config));
    session = { config, key };
  } catch (error) {
    update({
      state: 'error',
      message:
        error instanceof Error
          ? `${stage}：${error.message}`
          : `${stage}失败，请核对文件夹授权`,
    });
    throw error;
  } finally {
    configuring = false;
  }
  await syncCloud();
}
export async function disconnectCloud() {
  configuring = true;
  try {
    clearTimeout(timer);
    if (running) await running;
    session = null;
    await AsyncStorage.removeItem(CONFIG);
    update({
      state: 'unconfigured',
      message: '已停止同步；本机及云盘中的记录均保留',
    });
  } finally {
    configuring = false;
  }
}
async function synchronize() {
  if (!session || configuring) return;
  const { config, key } = session;
  update({
    ...status,
    state: 'syncing',
    message: '正在合并文件夹中的各设备记录…',
  });
  try {
    const check = await readText(config.access, MANIFEST);
    if (!check || manifest(check).vault !== config.vault)
      throw new Error('同步文件夹已改变，请重新选择原文件夹');
    if ((await unseal(manifest(check).check, key)) !== CHECK)
      throw new Error('同步密钥不匹配');
    // Old avatars must contain image bytes rather than another device’s private path.
    const avatar = await Storage.getItem('runnerAvatar');
    if (avatar?.startsWith('file:'))
      await Storage.setItem(
        'runnerAvatar',
        `data:image/jpeg;base64,${await new File(avatar).base64()}`,
      );
    const names = (await folderNames(config.access)).filter((name) =>
      /^device-[a-f0-9-]{36}\.mdsync$/.test(name),
    );
    const incoming: RecordMap[] = [];
    for (const name of names) {
      const raw = await readText(config.access, name);
      if (!raw) throw new Error('云盘文件尚未下载完成，请稍后重试');
      incoming.push(parseSnapshot(await unseal(raw, key)).records);
    }
    const merged = await syncSnapshot(mergeRecords(...incoming));
    // Include any local writes that arrived while cloud files were being read.
    const latest = await getSyncSnapshot();
    const payload: Snapshot = {
      format: 'MyDailySync',
      version: 1,
      records: latest.records,
    };
    await writeText(
      config.access,
      `device-${merged.device}.mdsync`,
      await seal(JSON.stringify(payload), key),
    );
    update({
      state: 'saved',
      message: '已写入所选文件夹；跨设备到达时间取决于 iCloud 云盘',
      lastSync: new Date().toISOString(),
      records: Object.values(latest.records).filter((row) => row.value !== null)
        .length,
    });
  } catch (error) {
    update({
      ...status,
      state: 'error',
      message:
        error instanceof Error
          ? error.message
          : '文件夹同步失败；本机修改已保留，稍后重试',
    });
  }
}
export async function syncCloud() {
  if (running) return running;
  running = synchronize().finally(() => {
    running = null;
  });
  return running;
}
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    void syncCloud();
  }, 1200);
}
async function restore() {
  try {
    const raw = await AsyncStorage.getItem(CONFIG);
    if (!raw) return;
    const config: Config = JSON.parse(raw);
    const access = await restoreFolder(config.access);
    const encoded = await SecureStore.getItemAsync(secureKey(config.vault));
    if (!encoded) throw new Error('请填入同步密钥并重新授权文件夹');
    session = {
      config: { ...config, access },
      key: await AESEncryptionKey.import(encoded, 'hex'),
    };
    await syncCloud();
  } catch {
    update({
      state: 'authorization',
      message: '请在设置中重新选择同一个 iCloud 云盘文件夹；本机数据保留',
    });
  }
}
export function startCloudSync() {
  consumers += 1;
  if (consumers === 1) {
    setSyncScheduler(schedule);
    void restore();
  }
  const poll = setInterval(() => {
    if (AppState.currentState === 'active') void syncCloud();
  }, 60000);
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncCloud();
  });
  return () => {
    consumers -= 1;
    clearInterval(poll);
    subscription.remove();
    if (!consumers) {
      setSyncScheduler(undefined);
      clearTimeout(timer);
    }
  };
}
