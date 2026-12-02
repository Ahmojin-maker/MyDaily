import React, { useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { File, Paths } from "expo-file-system";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import {
  backupKey,
  createBackup,
  restoreBackup,
} from "../services/localBackup";

export function LocalBackupPanel() {
  const [pending,setPending]=useState<string|null>(null);
  const [key, setKey] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] =
    useState("数据保存在本机，可随时手动导出备份。");
  async function exportFile() {
    setBusy(true);
    let file: File | undefined;
    try {
      if (!(await Sharing.isAvailableAsync()))
        throw new Error("当前设备无法打开文件分享菜单");
      const payload = await createBackup();
      const name = `MyDaily-Backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      file = new File(Paths.cache, name);
      file.writeSync(payload);
      await Sharing.shareAsync(file.uri, {
        mimeType: "application/json",
        UTI: "public.json",
        dialogTitle: "保存 MyDaily 备份",
      });
      setMessage(
        "已打开导出菜单，请确认已在“文件”或网盘保存。新备份不需要恢复密钥。",
      );
    } catch (error) {
      Alert.alert(
        "备份未完成",
        error instanceof Error ? error.message : "请重试",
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
        type: "*/*",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled) return;
      const file = new File(picked.assets[0].uri);
      if (file.size > 20 * 1024 * 1024) throw new Error("备份文件超过 20MB");
      const text = await file.text();
      const envelope=JSON.parse(text);
      if(envelope.format!=="MyDailyBackup")throw new Error("不支持的备份文件");
      const records=Object.values(envelope.snapshot?.records||{}) as {key:string;value:string|null}[];
      setMessage(`待恢复备份 · ${envelope.createdAt || "日期未知"} · ${records.filter(r=>r.value!==null).length} 条可见记录${envelope.version===1 ? "（旧加密备份，解密后校验）" : ""}。包含 ${[...new Set(records.map(r=>r.key.startsWith("meal:")?"饮食":r.key.startsWith("food:")?"食物库":r.key.startsWith("subscription:")?"订阅":r.key.includes("runningPlan")?"跑步计划":r.key.includes("cigarettes")?"香烟库存":r.key.includes("gear")||r.key.includes("Accessories")?"装备":r.key.includes("token")||r.key.includes("url")?"连接设置":"偏好设置"))].join("、")}。合并时保留本机较新的修改与删除。`);
      setPending(text);
    } catch (error) {
      Alert.alert(
        "恢复未完成",
        error instanceof Error ? error.message : "请重试",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.card}>
      <Text style={styles.title}>本地备份与恢复</Text>
      {pending && <View><Pressable disabled={busy} onPress={async()=>{setBusy(true);try{const count=await restoreBackup(pending,key.trim());setPending(null);setMessage(`已合并 ${count} 条记录，本机较新修改与删除保留。`);}catch(e){Alert.alert("恢复失败",(e as Error).message);}finally{setBusy(false);}}}><Text style={styles.link}>确认合并恢复</Text></Pressable><Pressable onPress={()=>setPending(null)}><Text>取消恢复</Text></Pressable></View>}
      <Text style={styles.text}>{message}</Text>
      <Text style={styles.text}>
        备份包含饮食、自定义食物、订阅、头像、待办筛选、装备价格与配件、香烟库存、跑步计划及连接口令。佳明原始记录可重新读取，手机日历和提醒事项由系统保存。
      </Text>
      <Text style={styles.text}>
        新备份为普通 JSON
        文件，换机恢复无需密钥。文件包含连接口令等个人数据，请保存到你自己的位置。
      </Text>
      <Pressable
        disabled={busy}
        style={styles.button}
        onPress={() => void exportFile()}
      >
        <Text style={styles.white}>{busy ? "处理中…" : "导出备份文件"}</Text>
      </Pressable>
      <Pressable onPress={() => setVisible((v) => !v)}>
        <Text style={styles.link}>
          {visible ? "收起旧版密钥" : "恢复以前的加密备份？"}
        </Text>
      </Pressable>
      {visible ? (
        <>
          <Text style={styles.text}>
            仅 v1.22.0 的旧备份需要原密钥；同一设备会优先尝试已保存的密钥。
          </Text>
          <TextInput
            style={styles.input}
            value={key}
            onChangeText={setKey}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="旧备份对应的 64 位密钥"
            accessibilityLabel="旧备份恢复密钥"
          />
          <Pressable
            onPress={async () => {
              try {
                setKey(await backupKey());
              } catch {
                Alert.alert("无法读取旧密钥");
              }
            }}
          >
            <Text style={styles.link}>读取本机旧密钥</Text>
          </Pressable>
          {key ? (
            <Text selectable style={styles.key}>
              {key}
            </Text>
          ) : null}
        </>
      ) : null}
      <Text style={styles.text}>
        恢复会合并记录，保留本机较新的修改和删除。若要找回本机已删除的旧内容，请先保留当前备份，再联系排查。
      </Text>
      <Pressable
        disabled={busy}
        style={styles.button}
        onPress={() =>
          Alert.alert(
            "从文件恢复",
            "将合并所选备份中的数据。建议先导出当前数据作为备份。",
            [
              { text: "取消", style: "cancel" },
              { text: "选择备份文件", onPress: () => void importFile() },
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
    backgroundColor: "#F0F8F5",
    borderRadius: 18,
    padding: 16,
    gap: 12,
    marginVertical: 14,
  },
  title: { fontSize: 16, fontWeight: "700", color: "#18181B" },
  text: { fontSize: 13, lineHeight: 21, color: "#65716E" },
  input: {
    backgroundColor: "#FFF",
    borderRadius: 10,
    padding: 12,
    color: "#18181B",
  },
  button: {
    backgroundColor: "#167B74",
    borderRadius: 12,
    padding: 13,
    alignItems: "center",
  },
  white: { color: "#FFF", fontWeight: "600" },
  link: { color: "#167B74", paddingVertical: 5 },
  key: { color: "#18181B", fontSize: 12, fontFamily: "monospace" },
});
