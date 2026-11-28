import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { LinearTransition, SlideInDown } from 'react-native-reanimated';
import {
  DEFAULT_SERVER_URL,
  getApiToken,
  getServerUrl,
  pingBackend,
  setApiToken,
  setServerUrl,
} from '../services/api';
import { APP_VERSION, CHANGELOG_HISTORY } from '../version';
import { SpringPressable } from './SpringPressable';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export const SettingsModal: React.FC<Props> = ({ visible, onClose, onSaved }) => {
  const [url, setUrl] = useState(DEFAULT_SERVER_URL);
  const [token, setToken] = useState('');
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusOk, setStatusOk] = useState<boolean>(false);
  const [showChangelog, setShowChangelog] = useState<boolean>(false);

  useEffect(() => {
    if (visible) {
      getServerUrl().then(setUrl);
      getApiToken().then(setToken);
      setStatusMsg(null);
    }
  }, [visible]);

  const handleTest = async () => {
    setTesting(true);
    setStatusMsg(null);
    const res = await pingBackend(url, token);
    setTesting(false);

    if (res.ok && res.auth_required && res.token_valid === false) {
      setStatusOk(false);
      setStatusMsg('⚠️ 已连上云端服务器，但「访问口令」未填或不匹配，请核对 API_SECRET_TOKEN');
      return;
    }

    setStatusOk(res.ok);
    if (res.ok) {
      setStatusMsg(
        `✅ 连接成功！服务器时间 ${res.server_time} · Gemini: ${
          res.gemini_configured ? '已就绪 ✨' : '未配置'
        }${res.auth_required ? ' · 口令验证通过 🔒' : ''}`
      );
    } else {
      setStatusMsg(`❌ 连接失败：${res.error}`);
    }
  };

  const handleSave = async () => {
    await setServerUrl(url || DEFAULT_SERVER_URL);
    await setApiToken(token);
    onSaved();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            Keyboard.dismiss();
            onClose();
          }}
        />
        <Animated.View
          entering={SlideInDown.springify().damping(24).stiffness(280)}
          layout={LinearTransition.springify().damping(22).stiffness(260)}
          style={styles.sheet}
        >
          <View style={styles.grabber} />
          <View style={styles.header}>
            <View style={styles.titleWrap}>
              <Text style={styles.title}>设置与版本</Text>
              <View style={styles.versionBadge}>
                <Text style={styles.versionBadgeTxt}>v{APP_VERSION}</Text>
              </View>
            </View>
            <SpringPressable onPress={onClose}>
              <Ionicons name="close-circle" size={26} color="#A1A1AA" />
            </SpringPressable>
          </View>

          <Text style={styles.label}>后端服务地址（云端 Render 网址 / 闲置电脑地址）</Text>
          <TextInput
            style={styles.input}
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://mydaily-backend-xxxx.onrender.com"
            placeholderTextColor="#A1A1AA"
          />

          <Text style={styles.label}>访问口令 API_SECRET_TOKEN（云端必填，本地电脑可留空）</Text>
          <TextInput
            style={styles.input}
            value={token}
            onChangeText={setToken}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="填 md_ 开头的安全口令，防止外人访问你的云端数据"
            placeholderTextColor="#A1A1AA"
          />

          <Text style={styles.hint}>
            • 以后若换到家里闲置电脑，只需把上方网址改回闲置电脑地址即可一秒切换！
          </Text>

          {statusMsg && (
            <View style={[styles.statusBox, { backgroundColor: statusOk ? '#ECFDF5' : '#FEF2F2' }]}>
              <Text style={[styles.statusTxt, { color: statusOk ? '#065F46' : '#991B1B' }]}>
                {statusMsg}
              </Text>
            </View>
          )}

          {/* In-App Changelog Toggle & List */}
          <SpringPressable
            style={styles.changelogToggle}
            scaleDown={0.985}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setShowChangelog((v) => !v);
            }}
          >
            <View style={styles.changelogToggleLeft}>
              <Ionicons name="sparkles-outline" size={16} color="#4F46E5" />
              <Text style={styles.changelogToggleTxt}>
                查看版本更新记录（当前 v{APP_VERSION}）
              </Text>
            </View>
            <Ionicons
              name={showChangelog ? 'chevron-up' : 'chevron-down'}
              size={16}
              color="#71717A"
            />
          </SpringPressable>

          {showChangelog && (
            <ScrollView style={styles.changelogScroll} nestedScrollEnabled>
              {CHANGELOG_HISTORY.map((entry, idx) => (
                <View
                  key={entry.version}
                  style={[styles.logItem, idx > 0 && styles.logItemBorder]}
                >
                  <View style={styles.logHeaderRow}>
                    <Text style={styles.logVer}>v{entry.version}</Text>
                    <Text style={styles.logTitle}>{entry.title}</Text>
                    <Text style={styles.logDate}>{entry.date}</Text>
                  </View>
                  {entry.changes.map((line, i) => (
                    <Text key={i} style={styles.logBullet}>
                      • {line}
                    </Text>
                  ))}
                </View>
              ))}
            </ScrollView>
          )}

          <View style={styles.btnRow}>
            <SpringPressable style={styles.testBtn} onPress={handleTest} disabled={testing}>
              {testing ? (
                <ActivityIndicator size="small" color="#18181B" />
              ) : (
                <Text style={styles.testBtnTxt}>测试连接</Text>
              )}
            </SpringPressable>
            <SpringPressable style={styles.saveBtn} onPress={handleSave}>
              <Text style={styles.saveBtnTxt}>保存并刷新</Text>
            </SpringPressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.34)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 34,
    gap: 10,
    maxHeight: '88%',
  },
  grabber: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#E4E4E7',
    alignSelf: 'center',
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#18181B',
  },
  versionBadge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 8,
  },
  versionBadgeTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4F46E5',
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#3F3F46',
    marginTop: 2,
  },
  input: {
    backgroundColor: '#F4F4F5',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14.5,
    color: '#18181B',
  },
  hint: {
    fontSize: 11.5,
    color: '#71717A',
    lineHeight: 16.5,
  },
  statusBox: {
    padding: 10,
    borderRadius: 12,
  },
  statusTxt: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  changelogToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#EEF2F6',
  },
  changelogToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  changelogToggleTxt: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  changelogScroll: {
    maxHeight: 175,
    backgroundColor: '#FAFAFA',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  logItem: {
    paddingVertical: 8,
    gap: 3,
  },
  logItemBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E4E4E7',
  },
  logHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  logVer: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#4F46E5',
  },
  logTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#18181B',
    flex: 1,
  },
  logDate: {
    fontSize: 11,
    color: '#A1A1AA',
  },
  logBullet: {
    fontSize: 12,
    color: '#52525B',
    lineHeight: 17.5,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  testBtn: {
    flex: 1,
    backgroundColor: '#F4F4F5',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  testBtnTxt: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#18181B',
  },
  saveBtn: {
    flex: 1.4,
    backgroundColor: '#1E222B',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  saveBtnTxt: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
