import React, { useState } from 'react';
import { Alert, Platform, Pressable, Share, Text, View } from 'react-native';
import { File } from 'expo-file-system';
import * as Picker from 'expo-document-picker';
import { agentToken, xunjiServer } from '../services/xunji';

export function XunjiConnection() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  async function run(importing: boolean) {
    setBusy(true);
    try {
      let skill: string | undefined;
      if (importing) {
        const picked = await Picker.getDocumentAsync({
          type: '*/*',
          copyToCacheDirectory: false,
        });
        if (picked.canceled) return;
        const asset = picked.assets[0];
        skill =
          Platform.OS === 'web'
            ? await (await fetch(asset.uri)).text()
            : await new File(asset.uri).text();
      }
      const token = await agentToken(skill);
      if (importing) {
        setNote('已保存连接');
        return;
      }
      const base = await xunjiServer();
      await Share.share({
        message: [
          'MyDaily 训记只读连接（请私下配置给受信任的 Agent）',
          'MCP / Streamable HTTP: ' + base + '/mcp/',
          'OpenAPI: ' + base + '/agent/openapi.json',
          'Authorization: Bearer ' + token,
        ].join('\n'),
      });
    } catch (e) {
      Alert.alert('训记连接', e instanceof Error ? e.message : '操作失败');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 10, paddingVertical: 12 }}>
      <Text style={{ fontWeight: '700' }}>训记 · Agent 只读连接</Text>
      <Text style={{ color: '#52525B' }}>
        获得连接的 Agent 可读取你的饮食、训练和身体记录。
      </Text>
      <Pressable disabled={busy} onPress={() => run(false)}>
        <Text style={{ color: '#0369A1', paddingVertical: 6 }}>
          分享只读连接
        </Text>
      </Pressable>
      <Pressable disabled={busy} onPress={() => run(true)}>
        <Text style={{ color: '#52525B', paddingVertical: 6 }}>
          从训记 Skill 恢复或更新授权
        </Text>
      </Pressable>
      {!!note && <Text>{note}</Text>}
    </View>
  );
}
