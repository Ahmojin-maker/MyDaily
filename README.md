# MyDaily · 个人佳明健康与苹果日程 AI 管家

专为 iPhone 自用打造的 Bento 卡片式「今日数字看板」，打通 **佳明中国区全量健康数据 + 苹果日历 + 苹果提醒事项 + Google AI Studio (Gemini) 语音速记与每日管家**。

---

## 一、 平时怎么启动使用？

项目根目录已经准备好了两个傻瓜式双击脚本：

1. **双击 `启动后端服务.bat`**
   启动你电脑上的私人 Python 服务（端口 `8000`），负责自动同步佳明中国区数据和调用 Gemini AI。
2. **双击 `启动手机开发扫码.bat`**
   启动 Expo 手机端服务（端口 `8081`）。

---

## 二、 手机 / 电脑怎么打开？

* **电脑浏览器直接预览**：访问 `http://localhost:8081`
* **iPhone 真机体验（推荐，支持原生读写苹果日历与提醒事项）**：
  1. 在 iPhone App Store 免费下载 **Expo Go**。
  2. 确保手机与电脑在同一局域网（或已连 Tailscale），打开 Expo Go 点击 **Enter URL manually**，输入：
     `exp://你的电脑IP:8081`（当前局域网为 `exp://172.17.108.5:8081`）。
  3. 首次打开允许「日历」「提醒事项」「麦克风」权限即可。

---

## 三、 出门在外用 5G 流量怎么同步佳明数据？（Tailscale 组网）

1. 在 Windows 电脑和 iPhone 上安装免费的 **Tailscale**（或国内 **ZeroTier / 贝锐蒲公英**），登录同一个账号。
2. 记下 Tailscale 分给你电脑的 `100.x.x.x` 专属地址。
3. 打开手机上的 MyDaily ➔ 点击右上角 **⚙ 设置** ➔ 把后端地址改为 `http://100.x.x.x:8000` 点保存。
4. 只要家里电脑没关机，出门在外随时下拉都能刷新最新佳明手表数据与 AI 总结！

---

## 四、 进阶：如何打包成独立 `.ipa` 自签安装到桌面？

当你用 Expo Go 调试完全满意、想脱离 Expo Go 拥有独立桌面图标时（无需 Mac 电脑）：
1. 可使用 Expo 官方免费云编译（`npx eas-cli build -p ios`）或 GitHub Actions macOS 云端构建导出 `.ipa`。
2. 在 Windows 电脑使用 **SideStore** 或 **Sideloadly** 登录你自己的免费 Apple ID 签名安装到 iPhone（配合 SideStore 可在手机端自动续签，无需每 7 天连电脑）。
