# MyDaily 项目协作规范 (Always-On Workspace Rules)

## 版本号与更新记录强制规范
每次对本项目（`mobile/` 前端或 `backend/` 后端）进行任何代码修改、功能新增、界面调整或问题修复时，**必须在同一次提交/修改中同步执行以下步骤**：

1. **递增版本号**（遵循语义化版本 `X.Y.Z`：新增独立功能升 `Y` 并将 `Z` 归零；修复、界面调整及已有功能的小改进只升 `Z`），保持以下位置版本号完全一致：
   - `CHANGELOG.md`（顶部新增最新版本小节，写明日期与修改内容）
   - `mobile/src/version.ts`（更新 `APP_VERSION` 并在 `CHANGELOG_HISTORY` 数组最前面插入本次更新摘要，确保手机端「设置」内可实时查看）
   - `mobile/app.json`（`expo.version`）
   - `mobile/package.json`（`version`）
   - `backend/server.py`（`FastAPI(..., version=...)`）
2. **每个版本记录开发来源**，同时写入 CHANGELOG.md 与 mobile/src/version.ts 中该版本的 development 数组。每条包含 platform、model、reasoning、source。
   - 记录实际参与该版本的模型与推理强度，多模型共同完成时追加多条记录。
   - 信息来源区分会话已确认信息与用户提供的历史信息，保留用户给出的模型原名。
   - 会话未提供的字段填写「未提供」，不得从日期、上一次版本或工具行为猜测当前模型和强度。
   - 模型切换时重新核对本次信息。用户指定的历史回填仅适用于已完成的对应版本。
   - 手机设置中的版本历史须展示模型与推理强度。
3. **向用户汇报时**，明确告知本次升级后的新版本号（例如 `已更新至 v1.4.1`）。

## 训记数据读取

处理用户主动要求的训记饮食、训练、身体或计划查询时，使用 MyDaily 的只读接口。连接方式与本机凭据位置见 [训记接口备忘](docs/xunji-api.md)。


## 跨平台开发交接

切回 Antigravity、Codex 或其他 Agent 时，先阅读本文件与 [开发交接与版本规则](docs/development-handoff.md)，再核对 CHANGELOG.md 和 mobile/src/version.ts。继续现有工作区前先检查 git status，保留用户未提交修改。发布沿用 GitHub main 推送触发 Render，并通过 /api/ping 核对版本；手机预览需要另外确认 Expo 服务与 iOS 包可下载。

历史模型归属由用户于 2026-11-30 提供，按版本记录中的 source 识别。具体模型与推理强度不代表后续会话的默认配置。

## IPA 打包规则（用户于 2026-11-30 确认）

用户目前使用 Expo 预览，计划自行签名安装 IPA。X.Y.Z 中 Y 变化（或 X 变化）时，发布同步构建未签名 Release IPA；仅 Z 变化时不自动重打包，继续 Expo 预览。GitHub Actions 的 build-ios-ipa.yml 在 main 推送时比较前后版本，只为功能版构建；手动 workflow_dispatch 仅在用户明确要求补打包或排障时使用。构建完成须核验产物并提供下载入口；不得将已排队或失败构建称为已生成 IPA。未签名 IPA 必须由用户自签后安装。不要在 workflow 输入、日志或 IPA 中内嵌访问口令。

iCloud 同步采用用户在系统“文件”中授权的 iCloud 云盘目录，不依赖 CloudKit。Expo Go 重启可能需重新授权；自签独立包通过本地 MyDailyFolder 模块保存安全范围书签。不要为免费自签配置不可用的 CloudKit entitlement。同步实现和边界见 docs/icloud-sync.md。

IPA 更新优先覆盖安装，保留本地缓存与用户数据。保持原始 bundleIdentifier `com.ahmojin.mydaily`，不为了新版本更换应用标识、不添加启动清空数据的逻辑；数据结构变化须迁移。提醒用户自签时沿用原签名账号/团队及最终应用标识，覆盖失败先排查而非要求卸载。Expo Go 与独立包的沙盒不同，首次迁移使用 iCloud 文件夹及同步密钥。

## 本地备份（用户于 2026-11-30 更新选择）

当前默认只保存本地数据，v1.22.0 停止启动自动文件夹同步，不接入云端数据库。v1.23.0 起设置提供普通 JSON 备份导出和选择文件合并恢复，新备份不加密、不需要密钥。旧 v1.22.0 加密备份仍支持凭原密钥恢复。不要在后续版本擅自重新启动文件夹或云端自动同步。旧云盘文件及其密钥保留，但当前手动备份格式是 MyDailyBackup v2，详细范围见 docs/local-backup.md。
