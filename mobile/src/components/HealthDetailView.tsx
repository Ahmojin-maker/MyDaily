import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Switch,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import type { GarminDailyData } from '../types';
import { logWeightToGarmin } from '../services/api';
import { KeyboardAwareSheet } from './KeyboardAwareSheet';
import { MealDiary } from './MealDiary';
import { SpringPressable } from './SpringPressable';

interface Props {
  date: string;
  health: GarminDailyData | null;
  onRefreshHealth?: () => void;
}

export const HealthDetailView: React.FC<Props> = ({
  health,
  date,
  onRefreshHealth,
}) => {
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [syncShortcut, setSyncShortcut] = useState(true);
  const [showShortcutGuide, setShowShortcutGuide] = useState(false);
  const [savingWeight, setSavingWeight] = useState(false);

  if (!health) {
    return (
      <View style={styles.container}>
        <MealDiary date={date} />
        <View style={styles.emptyCard}>
          <Ionicons name="watch-outline" size={36} color="#A1A1AA" />
          <Text style={styles.emptyTitle}>暂未拉取到佳明手表数据</Text>
          <Text style={styles.emptySub}>
            请下拉刷新或点击右上角设置检查云端连接
          </Text>
        </View>
      </View>
    );
  }

  const { activity, body, training_recovery: rec } = health;

  const handleSaveWeight = async () => {
    const num = parseFloat(weightInput.replace(',', '.'));
    if (Number.isNaN(num) || num <= 25 || num >= 250) {
      Alert.alert('请输入有效体重', '例如 81.5（单位：kg）');
      return;
    }
    try {
      setSavingWeight(true);
      await logWeightToGarmin(num);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
      setWeightModalOpen(false);
      setWeightInput('');
      onRefreshHealth?.();

      if (syncShortcut && Platform.OS === 'ios') {
        const shortcutUrl = `shortcuts://run-shortcut?name=${encodeURIComponent(
          'MyDaily同步体重',
        )}&input=text&text=${encodeURIComponent(String(num))}`;
        const canOpen = await Linking.canOpenURL(shortcutUrl);
        if (canOpen) {
          await Linking.openURL(shortcutUrl);
          return;
        }
      }
      Alert.alert('已同步至佳明！', `最新体重 ${num} kg 已写入佳明中国区。`);
    } catch (err: any) {
      Alert.alert('记录失败', err?.message || '请稍后重试');
    } finally {
      setSavingWeight(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* 2. Fat-Loss TDEE, Recovery Time & Weight Sync Card */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="flame" size={18} color="#EA580C" />
          <Text style={styles.cardTitle}>减脂热量、恢复时间与体重</Text>
          <SpringPressable
            style={styles.recordWeightPill}
            onPress={() => {
              setWeightInput(body?.weight_kg ? String(body.weight_kg) : '');
              setWeightModalOpen(true);
            }}
          >
            <Ionicons name="scale-outline" size={14} color="#FFFFFF" />
            <Text style={styles.recordWeightTxt}>记体重</Text>
          </SpringPressable>
        </View>

        <View style={styles.statGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>
              {body?.total_kcal ?? Math.round(activity.total_kcal || 0)}
            </Text>
            <Text style={styles.statLbl}>今日总消耗</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: '#059669' }]}>
              {body?.fat_loss_intake_target_kcal ?? '--'}
            </Text>
            <Text style={styles.statLbl}>减脂建议摄入</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: '#4F46E5' }]}>
              {rec?.recovery_hours != null ? `${rec.recovery_hours}h` : '--'}
            </Text>
            <Text style={styles.statLbl}>完全恢复需</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{body?.weight_kg ?? '--'}</Text>
            <Text style={styles.statLbl}>体重 (kg)</Text>
          </View>
        </View>
        <View style={{ gap: 2, marginTop: 2 }}>
          <Text style={styles.footnote}>
            基础代谢 {body?.bmr_kcal ?? '--'} + 活动 {body?.active_kcal ?? 0}{' '}
            千卡
          </Text>
          {rec?.acute_load != null && (
            <Text style={styles.footnote}>
              急性负荷 {rec.acute_load}（{rec.load_feedback || '正常'}）
            </Text>
          )}
          {body?.bmi != null && (
            <Text style={styles.footnote}>BMI {body.bmi}</Text>
          )}
          {body?.fitness_age != null && (
            <Text style={styles.footnote}>体能年龄 {body.fitness_age} 岁</Text>
          )}
        </View>
      </View>

      <MealDiary date={date} />

      {/* Weight Logger Modal (Garmin Direct + iOS Shortcut -> Apple Health -> 训记) */}
      <KeyboardAwareSheet
        visible={weightModalOpen}
        onClose={() => setWeightModalOpen(false)}
        header={
          <View style={[styles.titleRow, { marginBottom: 0 }]}>
            <Text style={styles.cardTitle}>记录体重 · 三端同步 (kg)</Text>
            <SpringPressable onPress={() => setWeightModalOpen(false)}>
              <Ionicons name="close-circle" size={26} color="#A1A1AA" />
            </SpringPressable>
          </View>
        }
        footer={
          <SpringPressable
            style={styles.saveWeightBtn}
            onPress={handleSaveWeight}
            disabled={savingWeight}
          >
            {savingWeight ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.saveWeightBtnTxt}>
                {syncShortcut && Platform.OS === 'ios'
                  ? '保存（同步佳明 + 苹果健康/训记）'
                  : '保存并同步至佳明'}
              </Text>
            )}
          </SpringPressable>
        }
      >
        <TextInput
          style={styles.weightInput}
          value={weightInput}
          onChangeText={setWeightInput}
          keyboardType="decimal-pad"
          placeholder="例如 82.3"
          placeholderTextColor="#A1A1AA"
          autoFocus
        />

        {Platform.OS === 'ios' && (
          <View style={styles.shortcutSwitchBox}>
            <View style={styles.shortcutRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.shortcutTitle}>
                  同时自动写入「苹果健康 → 训记」
                </Text>
                <Text style={styles.shortcutSub}>
                  通过 iOS 官方快捷指令免开发者证书直写 HealthKit
                </Text>
              </View>
              <Switch
                value={syncShortcut}
                onValueChange={setSyncShortcut}
                trackColor={{ false: '#E4E4E7', true: '#10B981' }}
              />
            </View>

            <SpringPressable
              onPress={() => setShowShortcutGuide((v) => !v)}
              style={{ marginTop: 6 }}
            >
              <Text style={styles.guideLink}>
                {showShortcutGuide
                  ? '▲ 收起首次 20 秒快捷指令配置说明'
                  : '▼ 首次使用？点此看 20 秒配好「MyDaily同步体重」快捷指令'}
              </Text>
            </SpringPressable>

            {showShortcutGuide && (
              <View style={styles.guideSteps}>
                <Text style={styles.guideTxt}>
                  1. 打开 iPhone 自带「快捷指令」App 点右上角 +
                  新建，改名为：MyDaily同步体重{'\n'}
                  2. 搜索添加动作「记录健康样本」➔ 类型选「体重」➔
                  数值长按选择「快捷指令输入」，单位选 kg 保存。{'\n'}
                  3. 在「训记 App → 我的 →
                  身体数据」开启同步苹果健康。以后在这输一次体重，佳明+苹果健康+训记三端秒同步！
                </Text>
              </View>
            )}
          </View>
        )}
      </KeyboardAwareSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
    paddingBottom: 20,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#27272A',
  },
  emptySub: {
    fontSize: 13,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 19,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#18181B',
    flex: 1,
  },
  recordWeightPill: {
    backgroundColor: '#1E222B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  recordWeightTxt: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  statGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statVal: {
    fontSize: 18.5,
    fontWeight: '700',
    color: '#18181B',
  },

  statLbl: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 3,
  },
  footnote: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 2,
    lineHeight: 17,
  },
  weightInput: {
    backgroundColor: '#F4F4F5',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 22,
    fontWeight: '700',
    color: '#18181B',
    textAlign: 'center',
  },
  shortcutSwitchBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EEF2F6',
  },
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  shortcutTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  shortcutSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  guideLink: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4F46E5',
  },
  guideSteps: {
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 9,
  },
  guideTxt: {
    fontSize: 11.5,
    color: '#475569',
    lineHeight: 17.5,
  },
  saveWeightBtn: {
    backgroundColor: '#1E222B',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  saveWeightBtnTxt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
