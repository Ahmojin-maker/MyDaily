import * as SecureStore from 'expo-secure-store';
import {
  AESEncryptionKey,
  AESSealedData,
  aesEncryptAsync,
  aesDecryptAsync,
} from 'expo-crypto';
import { File } from 'expo-file-system';
import Storage, { getSyncSnapshot, syncSnapshot } from './syncedStorage';
import { parseSnapshot } from './cloudData';

const KEY = 'mydaily.localBackup.key.v1';
const MAX_SIZE = 20 * 1024 * 1024;
async function encryptionKey(hex: string) {
  if (!/^[a-fA-F0-9]{64}$/.test(hex.trim()))
    throw new Error('请填写备份对应的 64 位恢复密钥');
  return AESEncryptionKey.import(hex.trim(), 'hex');
}
export async function backupKey() {
  const saved = await SecureStore.getItemAsync(KEY);
  if (saved) return saved;
  const key = await AESEncryptionKey.generate();
  const hex = await key.encoded('hex');
  await SecureStore.setItemAsync(KEY, hex);
  return hex;
}
export async function createBackup(hex: string): Promise<string> {
  const key = await encryptionKey(hex);
  const avatar = await Storage.getItem('runnerAvatar');
  if (avatar?.startsWith('file:')) {
    await Storage.setItem(
      'runnerAvatar',
      `data:image/jpeg;base64,${await new File(avatar).base64()}`,
    );
  }
  const snapshot = await getSyncSnapshot();
  const encrypted = await aesEncryptAsync(
    new TextEncoder().encode(
      JSON.stringify({
        format: 'MyDailySync',
        version: 1,
        records: snapshot.records,
      }),
    ),
    key,
  );
  const output = JSON.stringify({
    format: 'MyDailyBackup',
    version: 1,
    createdAt: new Date().toISOString(),
    encrypted: await encrypted.combined('base64'),
  });
  if (output.length > MAX_SIZE)
    throw new Error('备份超过 20MB，请先缩小头像图片');
  return output;
}
export async function restoreBackup(
  text: string,
  hex: string,
): Promise<number> {
  if (text.length > MAX_SIZE) throw new Error('备份文件超过 20MB');
  let incoming;
  try {
    const envelope = JSON.parse(text);
    if (
      envelope.format !== 'MyDailyBackup' ||
      envelope.version !== 1 ||
      typeof envelope.encrypted !== 'string'
    )
      throw new Error();
    const key = await encryptionKey(hex);
    const bytes = await aesDecryptAsync(
      AESSealedData.fromCombined(envelope.encrypted),
      key,
    );
    incoming = parseSnapshot(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('文件损坏、格式不支持或恢复密钥不匹配；未导入数据');
  }
  // Validate every record before any persistent write; merge keeps newer local edits.
  await syncSnapshot(incoming.records);
  return Object.values(incoming.records).filter((row) => row.value !== null)
    .length;
}
