import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import type { VoiceActionItem, VoiceNoteItem } from '../types';
import { deleteVoiceNote, reanalyzeVoiceNote, uploadVoiceNote } from '../services/api';

interface Props {
  dateStr: string;
  notes: VoiceNoteItem[];
  onNotesChanged: () => Promise<void>;
  onAddActionToReminders: (item: VoiceActionItem) => Promise<void>;
}

export const VoiceMemoSection: React.FC<Props> = ({
  dateStr,
  notes,
  onNotesChanged,
  onAddActionToReminders,
}) => {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 300);

  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const startRec = async () => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('需要麦克风权限', '请在 iPhone 系统设置中允许麦克风访问以录制语音速记。');
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch (err: any) {
      Alert.alert('启动录音失败', err?.message || '请重试');
    }
  };

  const stopAndUpload = async () => {
    try {
      const durSec = Math.max(1, (recorderState.durationMillis || 0) / 1000);
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

      const uri = recorder.uri;
      if (!uri) {
        Alert.alert('录音未生成文件', '请再试一次');
        return;
      }
      setUploading(true);
      await uploadVoiceNote(uri, `memo_${Date.now()}.m4a`, 'audio/mp4', durSec, dateStr);
      await onNotesChanged();
    } catch (err: any) {
      Alert.alert('上传语音速记失败', err?.message || '请确认手机已连上电脑后端服务');
    } finally {
      setUploading(false);
    }
  };

  const importAppleVoiceMemo = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['audio/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets || picked.assets.length === 0) {
        return;
      }
      const asset = picked.assets[0];
      setUploading(true);
      await uploadVoiceNote(
        asset.uri,
        asset.name || `apple_memo_${Date.now()}.m4a`,
        asset.mimeType || 'audio/mp4',
        0,
        dateStr
      );
      await onNotesChanged();
    } catch (err: any) {
      Alert.alert('导入录音失败', err?.message || '请检查后端连接');
    } finally {
      setUploading(false);
    }
  };

  const handleReanalyze = async (noteId: string) => {
    try {
      setBusyId(noteId);
      await reanalyzeVoiceNote(noteId, dateStr);
      await onNotesChanged();
    } catch (err: any) {
      Alert.alert('AI 解析失败', err?.message || '请检查 GEMINI_API_KEY 配置');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (noteId: string) => {
    try {
      setBusyId(noteId);
      await deleteVoiceNote(noteId, dateStr);
      await onNotesChanged();
    } finally {
      setBusyId(null);
    }
  };

  const recSec = Math.floor((recorderState.durationMillis || 0) / 1000);

  return (
    <View style={styles.wrap}>
      {/* Recorder Hero Card */}
      <View style={styles.recorderCard}>
        <Text style={styles.heroTitle}>
          {recorderState.isRecording ? `正在录音 · ${recSec} 秒` : '语音速记 · AI 自动提取待办'}
        </Text>
        <Text style={styles.heroSub}>
          {recorderState.isRecording
            ? '说完点击下方红色按钮结束，Gemini 将自动转写并提炼提醒事项'
            : '随时说出想法、会议纪要或待办；也支持从系统「语音备忘录」分享存到文件后导入'}
        </Text>

        <View style={styles.btnRow}>
          {recorderState.isRecording ? (
            <TouchableOpacity style={[styles.mainRecBtn, styles.stopBtn]} onPress={stopAndUpload}>
              <Ionicons name="stop" size={22} color="#FFFFFF" />
              <Text style={styles.mainRecTxt}>结束并交由 AI 整理</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.mainRecBtn}
              onPress={startRec}
              disabled={uploading}
            >
              {uploading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Ionicons name="mic" size={22} color="#FFFFFF" />
              )}
              <Text style={styles.mainRecTxt}>
                {uploading ? '正在上传并 AI 解析...' : '点击开始语音速记'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {!recorderState.isRecording && !uploading && (
          <TouchableOpacity style={styles.importBtn} onPress={importAppleVoiceMemo}>
            <Ionicons name="folder-open-outline" size={16} color="#52525B" />
            <Text style={styles.importTxt}>从苹果「语音备忘录 / 文件」导入录音</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Recorded Notes List */}
      <Text style={styles.sectionHeader}>今日语音记录 ({notes.length})</Text>

      {notes.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTxt}>今天还没有语音速记，录一段试试吧</Text>
        </View>
      ) : (
        notes.map((n) => (
          <View key={n.id} style={styles.noteCard}>
            <View style={styles.noteTop}>
              <View style={styles.timeBadge}>
                <Ionicons name="mic-outline" size={13} color="#4F46E5" />
                <Text style={styles.timeBadgeTxt}>
                  {n.created_time}
                  {n.duration_seconds > 0 ? ` · ${Math.round(n.duration_seconds)}秒` : ''}
                </Text>
              </View>
              <View style={styles.noteActions}>
                <TouchableOpacity onPress={() => handleReanalyze(n.id)} disabled={busyId === n.id}>
                  <Text style={styles.reanalyzeLink}>
                    {busyId === n.id ? '处理中...' : 'AI重算'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(n.id)} disabled={busyId === n.id}>
                  <Ionicons name="trash-outline" size={16} color="#A1A1AA" />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.noteTitle}>{n.title}</Text>
            <Text style={styles.noteTranscript}>{n.transcript}</Text>

            {n.action_items && n.action_items.length > 0 && (
              <View style={styles.todoExtractBox}>
                <Text style={styles.todoExtractLabel}>✦ AI 识别到的待办（点击直接写入苹果提醒事项）：</Text>
                {n.action_items.map((act, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.extractChip}
                    onPress={() => onAddActionToReminders(act)}
                  >
                    <Ionicons name="add-circle" size={17} color="#2563EB" />
                    <Text style={styles.extractChipTxt}>
                      {act.title}
                      {act.due_time_hint ? ` (${act.due_time_hint})` : ''}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        ))
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
    paddingBottom: 24,
  },
  recorderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  heroTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#18181B',
  },
  heroSub: {
    fontSize: 12.5,
    color: '#71717A',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  btnRow: {
    marginTop: 16,
    width: '100%',
  },
  mainRecBtn: {
    backgroundColor: '#1E222B',
    borderRadius: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  stopBtn: {
    backgroundColor: '#DC2626',
  },
  mainRecTxt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  importBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  importTxt: {
    fontSize: 12.5,
    color: '#52525B',
    fontWeight: '500',
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: '700',
    color: '#27272A',
    marginTop: 4,
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
  },
  emptyTxt: {
    fontSize: 13,
    color: '#A1A1AA',
  },
  noteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 15,
    gap: 7,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.04)',
  },
  noteTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  timeBadgeTxt: {
    fontSize: 11.5,
    color: '#4F46E5',
    fontWeight: '600',
  },
  noteActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reanalyzeLink: {
    fontSize: 12,
    color: '#4F46E5',
    fontWeight: '600',
  },
  noteTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#18181B',
  },
  noteTranscript: {
    fontSize: 13.5,
    color: '#52525B',
    lineHeight: 20,
  },
  todoExtractBox: {
    marginTop: 6,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  todoExtractLabel: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  extractChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  extractChipTxt: {
    fontSize: 13,
    color: '#1D4ED8',
    fontWeight: '600',
    flex: 1,
  },
});
