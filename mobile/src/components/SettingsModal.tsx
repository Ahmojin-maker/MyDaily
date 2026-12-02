import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  DEFAULT_SERVER_URL,
  getApiToken,
  getServerUrl,
  pingBackend,
  resetGarminCache,
  setApiToken,
  setServerUrl,
} from "../services/api";
import {
  APP_VERSION,
  CHANGELOG_HISTORY,
  type ChangelogEntry,
} from "../version";
import { LocalBackupPanel } from "./LocalBackupPanel";
import { XunjiConnection } from "./XunjiConnection";
import { KeyboardAwareSheet } from "./KeyboardAwareSheet";
import { SpringPressable } from "./SpringPressable";

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}
type Section =
  | "home"
  | "connection"
  | "cloud"
  | "personalization"
  | "integrations"
  | "versions"
  | "cache";
const sections: {
  key: Exclude<Section, "home">;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    key: "cache",
    title: "佳明缓存",
    subtitle: "清除旧运动数据并从佳明重新读取",
    icon: "refresh-circle-outline",
  },
  {
    key: "connection",
    title: "连接",
    subtitle: "后端服务地址与访问口令",
    icon: "server-outline",
  },
  {
    key: "cloud",
    title: "备份与恢复",
    subtitle: "导出备份文件、恢复本地数据",
    icon: "cloud-outline",
  },
  {
    key: "personalization",
    title: "个性化",
    subtitle: "应用名称与桌面图标",
    icon: "color-palette-outline",
  },
  {
    key: "integrations",
    title: "第三方接入",
    subtitle: "训记 Agent 只读连接",
    icon: "extension-puzzle-outline",
  },
  {
    key: "versions",
    title: "版本更新",
    subtitle: `当前版本 v${APP_VERSION}`,
    icon: "sparkles-outline",
  },
];
function ReleaseDetails({ entry }: { entry: ChangelogEntry }) {
  return (
    <View style={styles.details}>
      {entry.changes.map((line, index) => (
        <Text key={index} style={styles.bullet}>
          • {line}
        </Text>
      ))}
      {entry.development.map((item, index) => (
        <Text key={index} style={styles.development}>
          开发 · {item.platform} · {item.model} · 推理强度 {item.reasoning}
          {"\n"}
          {item.source}
        </Text>
      ))}
    </View>
  );
}
function VersionUpdates() {
  const [showHistory, setShowHistory] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const current = CHANGELOG_HISTORY.find(
    (entry) => entry.version === APP_VERSION,
  );
  const older = CHANGELOG_HISTORY.filter(
    (entry) => entry.version !== APP_VERSION,
  );
  return (
    <View style={styles.content}>
      <View style={styles.card}>
        <Text style={styles.version}>v{APP_VERSION}</Text>
        <Text style={styles.heading}>当前版本</Text>
        {current ? (
          <>
            <Text style={styles.label}>
              {current.title} · {current.date}
            </Text>
            <ReleaseDetails entry={current} />
          </>
        ) : null}
      </View>
      <SpringPressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showHistory }}
        onPress={() => setShowHistory((value) => !value)}
        style={styles.row}
      >
        <View style={styles.grow}>
          <Text style={styles.heading}>历史版本</Text>
          <Text style={styles.hint}>{older.length} 个版本</Text>
        </View>
        <Text style={styles.link}>{showHistory ? "收起" : "展开"}</Text>
        <Ionicons
          name={showHistory ? "chevron-up" : "chevron-down"}
          size={17}
          color="#71717A"
        />
      </SpringPressable>
      {showHistory
        ? older.map((entry) => (
            <View key={entry.version} style={styles.card}>
              <SpringPressable
                accessibilityRole="button"
                accessibilityState={{
                  expanded: Boolean(expanded[entry.version]),
                }}
                onPress={() =>
                  setExpanded((values) => ({
                    ...values,
                    [entry.version]: !values[entry.version],
                  }))
                }
                style={styles.releaseHeader}
              >
                <View style={styles.grow}>
                  <Text style={styles.label}>
                    v{entry.version} · {entry.title}
                  </Text>
                  <Text style={styles.hint}>{entry.date}</Text>
                </View>
                <Text style={styles.link}>
                  {expanded[entry.version] ? "收起" : "展开"}
                </Text>
              </SpringPressable>
              {expanded[entry.version] ? (
                <ReleaseDetails entry={entry} />
              ) : null}
            </View>
          ))
        : null}
    </View>
  );
}
function Personalization() {
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>应用外观</Text>
      <View style={styles.row}>
        <Image
          source={require("../../assets/icon.png")}
          style={styles.iconPreview}
        />
        <View style={styles.grow}>
          <Text style={styles.heading}>MyDaily</Text>
          <Text style={styles.hint}>默认应用名称与图标</Text>
        </View>
      </View>
      <Text style={styles.hint}>
        桌面名称修改与内置图标切换暂未开放，后续更新再加入。
      </Text>
    </View>
  );
}
export const SettingsModal: React.FC<Props> = ({
  visible,
  onClose,
  onSaved,
}) => {
  const [section, setSection] = useState<Section>("home");
  const [url, setUrl] = useState(DEFAULT_SERVER_URL);
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [cacheMessage, setCacheMessage] = useState("");
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  useEffect(() => {
    if (!visible || section !== "connection") return;
    let live = true;
    Promise.all([getServerUrl(), getApiToken()])
      .then(([nextUrl, nextToken]) => {
        if (live) {
          setUrl(nextUrl);
          setToken(nextToken);
          setStatus(null);
          setShowToken(false);
        }
      })
      .catch(() => {
        if (live) setStatus({ ok: false, text: "读取连接设置失败，请重试" });
      });
    return () => {
      live = false;
    };
  }, [visible, section]);
  function close() {
    setSection("home");
    setShowToken(false);
    onClose();
  }
  async function test() {
    setTesting(true);
    setStatus(null);
    try {
      const result = await pingBackend(url, token);
      const ok =
        result.ok && !(result.auth_required && result.token_valid === false);
      setStatus({
        ok,
        text: ok
          ? `连接成功 · ${result.server_time}`
          : result.ok
            ? "访问口令未填或不匹配，请核对云端访问口令"
            : `连接失败：${result.error}`,
      });
    } finally {
      setTesting(false);
    }
  }
  async function save() {
    setSaving(true);
    try {
      await setServerUrl(url || DEFAULT_SERVER_URL);
      await setApiToken(token);
      onSaved();
      close();
    } catch {
      Alert.alert("连接设置未保存", "请稍后重试。");
    } finally {
      setSaving(false);
    }
  }
  const title =
    section === "home"
      ? "设置"
      : sections.find((item) => item.key === section)!.title;
  return (
    <KeyboardAwareSheet
      visible={visible}
      onClose={close}
      header={
        <View style={styles.header}>
          <View style={styles.headerTitle}>
            {section !== "home" ? (
              <SpringPressable
                accessibilityLabel="返回设置"
                onPress={() => setSection("home")}
              >
                <Ionicons name="chevron-back" size={24} color="#18181B" />
              </SpringPressable>
            ) : null}
            <Text style={styles.title}>{title}</Text>
            {section === "home" ? (
              <Text style={styles.badge}>v{APP_VERSION}</Text>
            ) : null}
          </View>
          <SpringPressable accessibilityLabel="关闭设置" onPress={close}>
            <Ionicons name="close-circle" size={27} color="#A1A1AA" />
          </SpringPressable>
        </View>
      }
      footer={
        section === "connection" ? (
          <View style={styles.buttons}>
            <SpringPressable
              style={styles.secondary}
              onPress={() => void test()}
              disabled={testing || saving}
            >
              {testing ? (
                <ActivityIndicator color="#18181B" />
              ) : (
                <Text style={styles.heading}>测试连接</Text>
              )}
            </SpringPressable>
            <SpringPressable
              style={styles.primary}
              onPress={() => void save()}
              disabled={saving || testing}
            >
              <Text style={styles.primaryText}>
                {saving ? "保存中…" : "保存并刷新"}
              </Text>
            </SpringPressable>
          </View>
        ) : undefined
      }
    >
      {section === "home" ? (
        <View style={styles.content}>
          {sections.map((item) => (
            <SpringPressable
              key={item.key}
              accessibilityRole="button"
              onPress={() => setSection(item.key)}
              style={styles.row}
            >
              <View style={styles.menuIcon}>
                <Ionicons name={item.icon} size={21} color="#167B74" />
              </View>
              <View style={styles.grow}>
                <Text style={styles.heading}>{item.title}</Text>
                <Text style={styles.hint}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={17} color="#A1A1AA" />
            </SpringPressable>
          ))}
        </View>
      ) : null}
      {section === "connection" ? (
        <View style={styles.content}>
          <Text style={styles.label}>后端服务地址</Text>
          <TextInput
            accessibilityLabel="后端服务地址"
            style={styles.input}
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder={DEFAULT_SERVER_URL}
          />
          <Text style={styles.label}>访问口令 API_SECRET_TOKEN</Text>
          <TextInput
            accessibilityLabel="云端访问口令"
            style={styles.input}
            value={token}
            onChangeText={setToken}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry={!showToken}
            placeholder="填写云端访问口令"
          />
          <SpringPressable onPress={() => setShowToken((value) => !value)}>
            <Text style={styles.link}>
              {showToken ? "隐藏口令" : "显示口令"}
            </Text>
          </SpringPressable>
          {status ? (
            <View
              style={[
                styles.notice,
                { backgroundColor: status.ok ? "#ECFDF5" : "#FEF2F2" },
              ]}
            >
              <Text
                style={[
                  styles.hint,
                  { color: status.ok ? "#065F46" : "#991B1B" },
                ]}
              >
                {status.text}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {section === "cache" ? (
        <View style={styles.content}>
          <Text style={styles.heading}>重新读取佳明运动数据</Text>
          <Text style={styles.hint}>
            清除本机和后端的运动列表、详情、轨迹、力量统计、运动日历及相关健康摘要缓存。用于同步你在佳明修改的旧记录；饮食、订阅、头像、装备偏好和连接口令保留。
          </Text>
          <Text style={styles.hint}>
            重新读取完整历史可能需要一段时间。离线或佳明暂不可用时，请联网后重试。
          </Text>
          <SpringPressable
            disabled={clearing}
            style={styles.primary}
            onPress={() =>
              Alert.alert(
                "清除佳明缓存并重新读取？",
                "只清除可重新下载的佳明缓存，首次读取可能较慢。",
                [
                  { text: "取消", style: "cancel" },
                  {
                    text: "清除并重新读取",
                    onPress: async () => {
                      setClearing(true);
                      setCacheMessage("正在清理，请稍候…");
                      try {
                        await resetGarminCache();
                        setCacheMessage(
                          "缓存已清除，正在重新读取；进入运动页面可查看最新历史记录。",
                        );
                        onSaved();
                      } catch (e) {
                        setCacheMessage(
                          e instanceof Error ? e.message : "清理失败，请重试",
                        );
                      } finally {
                        setClearing(false);
                      }
                    },
                  },
                ],
              )
            }
          >
            <Text style={styles.primaryText}>
              {clearing ? "清理中…" : "清除缓存并重新读取"}
            </Text>
          </SpringPressable>
          {cacheMessage ? (
            <Text style={styles.hint}>{cacheMessage}</Text>
          ) : null}
        </View>
      ) : null}
      {section === "cloud" ? <LocalBackupPanel /> : null}
      {section === "personalization" ? <Personalization /> : null}
      {section === "integrations" ? <XunjiConnection /> : null}
      {section === "versions" ? <VersionUpdates /> : null}
    </KeyboardAwareSheet>
  );
};
const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: { flexDirection: "row", alignItems: "center", gap: 9 },
  title: { fontSize: 20, fontWeight: "700", color: "#18181B" },
  badge: {
    fontSize: 12,
    color: "#4F46E5",
    backgroundColor: "#EEF2FF",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  content: { gap: 12, paddingVertical: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 15,
    borderRadius: 16,
    backgroundColor: "#F7F7F5",
  },
  menuIcon: { padding: 9, borderRadius: 13, backgroundColor: "#E5F2ED" },
  grow: { flex: 1, gap: 4 },
  heading: { fontSize: 15, fontWeight: "600", color: "#18181B" },
  hint: { fontSize: 12, lineHeight: 19, color: "#71717A" },
  link: { fontSize: 13, color: "#167B74", paddingVertical: 8 },
  card: { padding: 16, gap: 10, borderRadius: 18, backgroundColor: "#F7F7F5" },
  version: { fontSize: 25, fontWeight: "800", color: "#167B74" },
  label: { fontSize: 13, fontWeight: "600", lineHeight: 21, color: "#3F3F46" },
  details: { gap: 8 },
  bullet: { fontSize: 13, lineHeight: 21, color: "#3F3F46" },
  development: { fontSize: 11, lineHeight: 18, color: "#71717A", marginTop: 4 },
  releaseHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  input: {
    backgroundColor: "#F4F4F5",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#18181B",
  },
  buttons: { flexDirection: "row", gap: 10 },
  secondary: {
    flex: 1,
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#F4F4F5",
  },
  primary: {
    flex: 1.3,
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#1E222B",
  },
  primaryText: { fontSize: 15, fontWeight: "600", color: "#FFF" },
  notice: { padding: 12, borderRadius: 12 },
  iconPreview: { width: 58, height: 58, borderRadius: 13 },
});
