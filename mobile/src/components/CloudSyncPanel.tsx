import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  connectCloud,
  disconnectCloud,
  getCloudStatus,
  savedSyncKey,
  subscribeCloud,
  syncCloud,
} from '../services/icloudSync';
import { remembersFolder } from '../services/cloudFolder';
export function CloudSyncPanel() {
  const [status, setStatus] = useState(getCloudStatus);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => subscribeCloud(setStatus), []);
  if (Platform.OS !== 'ios')
    return (
      <Text style={styles.hint}>
        iCloud 云盘同步请在 iPhone / iPad 上设置。
      </Text>
    );
  async function connect() {
    setBusy(true);
    try {
      await connectCloud(key.trim());
      setKey(await savedSyncKey());
    } catch (error) {
      Alert.alert(
        '文件夹未连接',
        error instanceof Error ? error.message : '请重试',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.card}>
      <Text style={styles.title}>iCloud 云盘同步</Text>
      <Text style={styles.hint}>
        在每台设备上选择 iCloud
        云盘中的同一个私人文件夹。同步饮食、自定义食物、订阅、头像、待办筛选、装备显示和排序、后端地址与访问口令。文件使用
        AES-GCM 加密。
      </Text>
      <Text style={styles.status}>{status.message}</Text>
      {status.lastSync ? (
        <Text style={styles.hint}>
          最近写入：{new Date(status.lastSync).toLocaleString()} ·{' '}
          {status.records ?? 0} 条记录
        </Text>
      ) : null}
      <Text style={styles.hint}>
        {remembersFolder
          ? '自签独立包可记住文件夹授权。'
          : 'Expo 预览重启后需重新选择文件夹；本机数据和云盘文件会保留。'}
        回到应用和应用打开期间会自动同步；系统关闭应用后不持续后台同步。
      </Text>
      <Text style={styles.label}>同步密钥（首次连接空文件夹时自动生成）</Text>
      <TextInput
        accessibilityLabel="iCloud 同步密钥"
        style={styles.input}
        value={key}
        onChangeText={setKey}
        secureTextEntry={!revealed}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="已有数据时，粘贴另一台设备的 64 位密钥"
        selectTextOnFocus
      />
      <Pressable
        onPress={async () => {
          if (!revealed && !key) setKey(await savedSyncKey());
          setRevealed(!revealed);
        }}
      >
        <Text style={styles.link}>
          {revealed ? '隐藏密钥' : '显示密钥（长按复制）'}
        </Text>
      </Pressable>
      {revealed && key ? (
        <Text selectable style={styles.key}>
          {key}
        </Text>
      ) : null}
      <Text style={styles.hint}>
        请保存好密钥，换机恢复需要它；密钥不会随同步文件上传，丢失后无法解密旧文件。
      </Text>
      <View style={styles.row}>
        <Pressable
          disabled={busy}
          onPress={() => void connect()}
          style={styles.button}
        >
          <Text style={styles.buttonText}>
            {busy ? '连接中…' : '选择 iCloud 文件夹'}
          </Text>
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={() => void syncCloud()}
          style={styles.secondary}
        >
          <Text style={styles.link}>立即同步</Text>
        </Pressable>
      </View>
      {status.state !== 'unconfigured' ? (
        <Pressable
          disabled={busy}
          onPress={() => {
            void disconnectCloud();
          }}
        >
          <Text style={styles.link}>停止同步（保留数据）</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: '#F0F8F5',
    gap: 8,
    marginVertical: 14,
  },
  title: { fontSize: 17, fontWeight: '700', color: '#18181B' },
  hint: { fontSize: 12, lineHeight: 19, color: '#65716E' },
  status: { fontSize: 13, color: '#11695A', lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '600', color: '#27272A' },
  input: {
    backgroundColor: '#FFF',
    padding: 12,
    borderRadius: 10,
    fontSize: 13,
    color: '#27272A',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  button: { backgroundColor: '#167B74', borderRadius: 12, padding: 12 },
  buttonText: { color: '#FFF', fontWeight: '600' },
  secondary: { padding: 4 },
  link: { color: '#167B74', fontSize: 13, paddingVertical: 7 },
  key: { fontFamily: 'monospace', fontSize: 12, color: '#18181B' },
});
