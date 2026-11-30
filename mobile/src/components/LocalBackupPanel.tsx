import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import {
  backupKey,
  createBackup,
  restoreBackup,
} from '../services/localBackup';

export function LocalBackupPanel() {
  const [key, setKey] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] =
    useState('数据保存在本机，可随时手动导出备份。');
  async function exportFile() {
    setBusy(true);
    let file: File | undefined;
    try {
      if (!(await Sharing.isAvailableAsync()))
        throw new Error('当前设备无法打开文件分享菜单');
      const ownKey = await backupKey();
      setKey(ownKey);
      setVisible(true);
      const payload = await createBackup(ownKey);
      const name = `MyDaily-Backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      file = new File(Paths.cache, name);
      file.writeSync(payload);
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        UTI: 'public.json',
        dialogTitle: '保存 MyDaily 加密备份',
      });
      setMessage(
        '已打开导出菜单，请确认已在“文件”或网盘保存；同时单独保存下方恢复密钥。',
      );
    } catch (error) {
      Alert.alert(
        '备份未完成',
        error instanceof Error ? error.message : '请重试',
      );
    } finally {
      try {
        file?.delete();
      } catch {
        /* Cache cleanup can be retried by the OS. */
      }
      setBusy(false);
    }
  }
  async function importFile() {
    setBusy(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled) return;
      const file = new File(picked.assets[0].uri);
      if (file.size > 20 * 1024 * 1024) throw new Error('备份文件超过 20MB');
      const text = await file.text();
      const hex = key.trim() || (await backupKey());
      const count = await restoreBackup(text, hex);
      setMessage(`已合并备份中的 ${count} 条记录；当前较新的修改与删除保留。`);
    } catch (error) {
      Alert.alert(
        '恢复未完成',
        error instanceof Error ? error.message : '请重试',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.card}>
      <Text style={styles.title}>本地备份与恢复</Text>
      <Text style={styles.text}>{message}</Text>
      <Text style={styles.text}>
        备份包含饮食、自定义食物、订阅、头像、待办筛选、装备偏好及连接设置。佳明原始记录可重新读取，手机日历和提醒事项由系统保存。
      </Text>
      <Text style={styles.text}>
        导出文件已加密，首次导出自动生成恢复密钥。请将文件与密钥分别保存；换机时两者都需要。这里不需要授权同步文件夹。
      </Text>
      <Pressable
        disabled={busy}
        style={styles.button}
        onPress={() => void exportFile()}
      >
        <Text style={styles.white}>{busy ? '处理中…' : '导出加密备份'}</Text>
      </Pressable>
      <Text style={styles.title}>恢复密钥</Text>
      <TextInput
        style={styles.input}
        value={key}
        onChangeText={setKey}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="换机时粘贴备份对应的 64 位密钥"
        accessibilityLabel="备份恢复密钥"
      />
      <Pressable
        disabled={busy}
        onPress={async () => {
          if (!key) setKey(await backupKey());
          setVisible(!visible);
        }}
      >
        <Text style={styles.link}>
          {visible ? '隐藏密钥' : '显示本机导出密钥'}
        </Text>
      </Pressable>
      {visible && key ? (
        <Text selectable style={styles.key}>
          {key}
        </Text>
      ) : null}
      <Text style={styles.text}>
        恢复会合并记录，保留本机较新的修改和删除。若要找回本机已删除的旧内容，请先保留当前备份，再联系排查。
      </Text>
      <Pressable
        disabled={busy}
        style={styles.button}
        onPress={() =>
          Alert.alert(
            '从文件恢复',
            '将合并所选备份中的数据。建议先导出当前数据作为备份。',
            [
              { text: '取消', style: 'cancel' },
              { text: '选择备份文件', onPress: () => void importFile() },
            ],
          )
        }
      >
        <Text style={styles.white}>选择文件恢复</Text>
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    backgroundColor: '#F0F8F5',
    borderRadius: 18,
    padding: 16,
    gap: 12,
    marginVertical: 14,
  },
  title: { fontSize: 16, fontWeight: '700', color: '#18181B' },
  text: { fontSize: 13, lineHeight: 21, color: '#65716E' },
  input: {
    backgroundColor: '#FFF',
    borderRadius: 10,
    padding: 12,
    color: '#18181B',
  },
  button: {
    backgroundColor: '#167B74',
    borderRadius: 12,
    padding: 13,
    alignItems: 'center',
  },
  white: { color: '#FFF', fontWeight: '600' },
  link: { color: '#167B74', paddingVertical: 5 },
  key: { color: '#18181B', fontSize: 12, fontFamily: 'monospace' },
});
