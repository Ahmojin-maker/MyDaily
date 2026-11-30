import { isRunningInExpoGo } from 'expo';
import { Directory, File } from 'expo-file-system';
import { requireOptionalNativeModule } from 'expo-modules-core';
interface FolderModule {
  pickerRevision?: number;
  pickAsync?: () => Promise<FolderAccess>;
  bookmarkAsync(uri: string): Promise<string>;
  resolveAsync(bookmark: string): Promise<string>;
  listAsync(bookmark: string): Promise<string[]>;
  readAsync(bookmark: string, name: string): Promise<string | null>;
  writeAsync(bookmark: string, name: string, value: string): Promise<void>;
}
const native = requireOptionalNativeModule<FolderModule>('MyDailyFolder');
export const remembersFolder = Boolean(native);
export type FolderAccess = { uri: string; bookmark?: string };
export async function pickFolder(): Promise<FolderAccess> {
  if (native?.pickAsync) return native.pickAsync();
  if (native || !isRunningInExpoGo())
    throw new Error('当前安装包缺少原生目录选择接口，请覆盖安装最新 IPA 后重试');
  const directory = await Directory.pickDirectoryAsync();
  return { uri: directory.uri };
}
export async function restoreFolder(
  access: FolderAccess,
): Promise<FolderAccess> {
  if (!native || !access.bookmark)
    throw new Error('请重新选择同一个 iCloud 云盘文件夹');
  return { ...access, uri: await native.resolveAsync(access.bookmark) };
}
export async function folderNames(access: FolderAccess) {
  return native && access.bookmark
    ? native.listAsync(access.bookmark)
    : new Directory(access.uri).list().map((file) => file.name);
}
export async function readText(access: FolderAccess, name: string) {
  if (native && access.bookmark) return native.readAsync(access.bookmark, name);
  const file = new File(access.uri, name);
  return file.exists ? file.text() : null;
}
export async function writeText(
  access: FolderAccess,
  name: string,
  value: string,
) {
  if (native && access.bookmark)
    return native.writeAsync(access.bookmark, name, value);
  // Each device owns its file. Publish completed snapshots; readers never consume temporary files.
  const temporary = new File(access.uri, name + '.tmp');
  await temporary.write(value);
  await temporary.move(new File(access.uri, name), { overwrite: true });
}
