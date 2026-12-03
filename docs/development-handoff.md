# 开发交接与版本规则

## 公开仓库隐私与构建规则（用户于 2026-12-03 明确要求）

本仓库已公开。本节适用于 Codex、Antigravity（反重力）及其他 Agent 的开发、提交、发布、日志输出和 IPA 构建。

- 个人数据与凭据默认保存在手机本地或本机仓库之外。禁止将佳明账号、密码、OAuth/登录令牌、API 密钥、后端访问口令、训记原始 Skill/Agent 连接令牌、签名证书/私钥、健康与轨迹记录、个人备份提交或上传至 GitHub。
- 禁止将上述内容放入 GitHub Actions 输入、Secrets、Variables、缓存、日志、构建产物、Release、Issue、PR 或评论。构建只读取公开源码及非敏感配置；IPA 不内嵌个人凭据、用户数据或本机环境文件，安装后在设备中配置连接。
- 用户已明确允许现有 Render 后端保留远程读取所必需的凭据，仅使用 Render 的私密环境配置；这是已有的明确授权，不代表允许存入 GitHub 或新增其他第三方存储。
- 测试数据必须为人工合成数据。示例配置仅含占位符。读取本机秘密用于检查时只在进程内处理，不打印原文，不把检查报告或原始日志放进仓库。
- 每次提交前检查暂存文件与 diff，核对 .gitignore 和 Docker 构建上下文排除项，检查硬编码秘密及用户数据。发现泄露时先停止推送与公开发布，完成清理后再继续。仅增加忽略规则无法清除已经提交的内容，须检查历史。
- 每次构建前检查 workflow 输入、环境变量及打包路径；构建完成后检查 Actions 日志和 IPA 内容，核对不含敏感值后才交付。不得以 GitHub 自动遮蔽日志代替检查。
- 已含敏感信息的历史日志或产物，先在仓库外保留并校验本地备份，再按用户授权删除云端副本；删除不可恢复内容前取得明确许可。已经公开泄露的凭据须更换，并更新授权使用方。
- 若工具无法完成检查，明确说明尚未验证的范围，不能宣称“已保证安全”或擅自上传。切换 Agent 后必须先阅读本节与 docs/development-handoff.md，继续遵守以上规则。

## 本机文件保存位置（用户于 2026-12-03 明确要求）

所有 MyDaily 开发文件默认保存在 `F:\Antigravity Workspace\MyDaily` 工作区。IPA、裁剪成品、二维码、预览图及临时检查输出统一放在工作区的 `local-artifacts/` 对应分类目录，不再默认写入下载文件夹或其他交付目录。原有源码位置不变。用户要求保留的私密审计备份放在 `local-artifacts/private-audit/`，该目录只用于本机保存，严禁提交 Git、上传 Actions 或加入 Docker/IPA 构建上下文。`.gitignore` 和 `.dockerignore` 必须排除整个 `local-artifacts/`。这是用户指定的本地存放位置，不能把“放在工作区”理解为允许公开其中的私密内容。

## 版本迭代

采用 X.Y.Z。新增独立功能升级 Y 并将 Z 归零，破坏兼容性的大版本调整升级 X。错误修复、视觉调整、已有能力的细化以及更新日志维护只升级 Z。例如分段距离选择、卡片移位、动作去重和人体图精细化都属于补丁；新增骑行、健身属于功能版本。遵循用户本次会话的明确指示。

同次修改同步 CHANGELOG.md、mobile/src/version.ts（APP_VERSION 与最前一条历史）、mobile/app.json、mobile/package.json 和 backend/server.py。package-lock.json 的根版本及 packages[""].version 同步，保持第三方依赖自身版本。后端 /api/ping 与 Agent OpenAPI 的版本也须一致。

## 逐版开发来源

每版都记录平台、模型、推理强度及信息来源。手机设置展示 development 数组，项目更新日志保留同样信息。多个模型参与时全部列出，可补充各自负责内容。无法确认时填写「未提供」，模型切换后重新核对，不沿用上次版本的来源。

历史回填依据是用户于 2026-11-30 提供的说明，属于用户标注，未通过服务商遥测逐次验证。

| 历史范围 | 平台 | 模型原名 | 推理强度 |
| --- | --- | --- | --- |
| v1.0.0 至 v1.10.1 | Antigravity | 4 carbon | High |
| 2026-11-29 的 GPT 开发版本，v1.11.0 至 v1.14.0 | Codex | GPT-6.2 Astra | High |
| 2026-11-30 已完成版本，v1.14.1 至 v1.17.6 | Codex | GPT-6.0 Sol | Medium |
| v1.17.7 本次记录维护 | Codex | GPT-6.1 Sol（会话标识） | 未提供 |

4 carbon 按用户原写法保留。上述历史范围用于回填，不决定之后的模型身份。若用户补充更精确的来源，应更正对应历史条目并保留更正说明。

## 接手入口与发布

项目根目录为 F:/Antigravity Workspace/MyDaily。先查 git status、最近 Git 提交、CHANGELOG.md、mobile/src/version.ts 和各目录 AGENTS.md，沿用当前工作区。

GitHub 仓库为 https://github.com/Ahmojin-maker/MyDaily ，main 推送会触发 Render。服务地址为 https://mydaily-backend.onrender.com 。发布后检查 /api/ping 返回的版本，手机 Expo 预览另行检查。完成适用的 TypeScript 与 lint 检查，再汇报已验证内容和仍未验证部分。

训记连接说明在 docs/xunji-api.md。凭据从本机私有配置读取，避免写入版本日志或提交仓库。

## IPA 打包规则（用户于 2026-12-02 更新确认）

后续无论大版本、功能版本还是补丁版本，发布时**均不自动构建 IPA**，统一先提供 Expo 预览；**仅当用户明确指示“可以构建 IPA”时**，才手动触发 GitHub Actions 的 `build-ios-ipa.yml`（`workflow_dispatch`）构建未签名 Release IPA。`build-ios-ipa.yml` 已移除 `push` 自动触发，仅保留手动 `workflow_dispatch`。构建完成须核验产物并提供下载入口；不得将已排队或失败构建称为已生成 IPA。未签名 IPA 必须由用户自签后安装。不要在 workflow 输入、日志或 IPA 中内嵌访问口令。

iCloud 同步采用用户在系统“文件”中授权的 iCloud 云盘目录，不依赖 CloudKit。Expo Go 重启可能需重新授权；自签独立包通过本地 MyDailyFolder 模块保存安全范围书签。不要为免费自签配置不可用的 CloudKit entitlement。同步实现和边界见 docs/icloud-sync.md。

IPA 更新优先覆盖安装，保留本地缓存与用户数据。保持原始 bundleIdentifier `com.ahmojin.mydaily`，不为了新版本更换应用标识、不添加启动清空数据的逻辑；数据结构变化须迁移。提醒用户自签时沿用原签名账号/团队及最终应用标识，覆盖失败先排查而非要求卸载。Expo Go 与独立包的沙盒不同，首次迁移使用 iCloud 文件夹及同步密钥。

### 构建机器容量不足时的备用入口

2026-11-30 的 v1.20.2 首次手动构建（run 46407796278）在排队后返回 `The job was not acquired by Runner of type hosted even after multiple attempts`，并提示 macOS ARM 容量不足；没有进入代码编译。workflow_dispatch 现支持 runner 选项，默认仍为 macos-latest；遇到该明确容量错误可选标准 macos-26-intel。主机架构变化不改变 generic/platform=iOS 的设备 ARM64 目标。不要使用缺少 Xcode 26.4+ 的旧镜像（Expo SDK 58 最低要求），不要自动切到收费的大型 runner。

镜像与要求来源：https://docs.github.com/en/actions/reference/runners/github-hosted-runners 、https://github.com/actions/runner-images/blob/main/images/macos/macos-26-Readme.md 、https://docs.expo.dev/versions/v58.0.0/ 。这里只修改打包基础设施，不修改 App/后端，因此保留 v1.20.2。

## 2026-11-30：v1.22.0 本地备份取代自动云同步

用户取消 MyDaily 云端数据库方案，选择本地存储与手动备份。App 不再启动 startCloudSync；设置的云同步入口替换为备份与恢复。已有 iCloud 同步代码和文件保留以便兼容排查，但不自动运行，不引入数据库、费用或新账号。备份采用 AES-GCM，密钥单独保存在 SecureStore 并由用户保存，恢复使用现有逐条合并与删除标记；不清空本地数据。详见 local-backup.md。

## 2026-12-01：v1.23.0 手动备份改为无需密钥

用户明确要求不加密，当前导出为 MyDailyBackup v2 普通 JSON，无需恢复密钥。保留 MyDailyBackup v1 的旧密钥解密兼容，不恢复自动云同步。营养目标/饮水通过独立 durable key 保存并备份。订阅新增结束日期、未知金额标记与按次续费历史；原起始日可空，价格未知不冒充免费，结束日及以后不再提醒。日数含首尾。详见 local-backup.md；IPA 仍按功能版规则构建。

## 2026-12-02：v1.24.0 缓存与启动

启动通过 readStartupCache 读取本机数据，健康/日历/提醒/语音/订阅分开更新，AI 不阻塞。运动汇总进入运动页时再读，提供缓存先显示回调。设置 → 佳明缓存调用鉴权 POST /api/garmin/cache/reset，清除后端派生 JSON，再删除本机指定缓存并使旧在途写入失效。后端运动/健康读取与清理以同一 RLock 串行化，内部并发任务不获取该锁；不要把锁加到并发工作线程调用的私有辅助方法，以免死锁。清理不删除登录 token、凭据、语音、饮食、订阅或个人偏好。不自动执行清理。

清理后首次进入运动页重新全量回填，失败不保存为空成功。细分肌群与最大重量使用 mydaily.strengthDisplay.muscles / records 保存折叠与固定项目；key 及校验纳入 cloudData 和手动备份。饮食主页面只保留前两块，餐次记录在同一个弹窗内切换记录/选食物，避免多层原生弹窗。

## 2026-12-02：v1.24.3 自定义结束日优先（替代旧的截止边界逻辑）

用户确认填写 endDate 后，日期目标就是该日，覆盖周期和最近续费推算；起始日可未知。computeNextBilling 先处理 endDate，再处理买断与周期，返回固定倒计时；过期返回负天数和 null nextDate，不滚动到下一期。订阅 UI 显示到期而非扣费，首页过滤负天数，系统提醒使用相同固定日期。清空 endDate 后恢复原周期。subscriptionDays 总使用天数含首尾的逻辑不变，倒计时到期当天为 0。

## 2026-12-02：v1.25.0 跑鞋成本与构建机器

价格以人民币分的整数存入 mydaily.gearPrices.v1，按佳明 gear.uuid 为键，与佳明缓存、装备显示排序设置分开。最多两位小数，空白清除，0 表示免费；每公里成本以当前佳明累计 distance_km 计算，0/负数/非有限里程暂不计算。cloudData 纳入价格 key 和结构校验，普通备份及旧加密格式快照均可保留；清理佳明缓存不删除价格。

当天自动 IPA run 46783220251 明确返回 hosted runner 未分配、macOS arm64 capacity constraints，已用标准 Intel run 46785512082 成功完成 v1.24.0。因此自动 feature build 默认标准 macos-26-intel，手动输入仍保留两种机器，generic iOS ARM64 目标不变，不选收费的大型机器。v1.25.0 同时打包 v1.24.1–1.24.3 补丁。


## v1.26.0：生活时间轴与九项体验调整（2026-12-02）

- 生活日历点击日期进入 `DayTimeline`，纯函数 `dayTimeline.ts` 负责按实际起止时间裁剪、跨日及重叠布局；全天活动和缺失时间不伪造时段。睡眠按醒来日期读取当天和次日（不读未来），月初额外读取前月跨夜运动；各来源失败保留已读取记录。
- 骑行详情速度来自 Garmin m/s × 3.6，曲线不复用被配速范围截断的数据；踏频来自 averageBikeCadence。完整公里图表和表格统一 splitTableRows 分组，包括长自动分段与最后不足一公里。详情缓存升级 v4，保留用户数据。
- 健身详情不显示配速与公里分段；strength_analytics 从 ACTIVE 组实际公斤 × 次数计算 muscle_volumes/region_volumes，与现有肌群参与计数使用相同映射；多肌群共同参与可能各计同组容量，不应横向求和当总容量。旧缓存缺字段展示待同步，不虚构容量。
- 睡眠指标不再折叠；每月回顾和最大重量的指定说明删除。餐次内复用现有训记 Skill 授权恢复入口和自动上传，不把授权文件或凭据打进包。缩小营养圆环/快捷图标。
- 增加缺失的局部淡入，不修改原有已减弱的 KeyboardAwareSheet 和地图收合动画。本机、普通手动备份和原 bundleIdentifier 规则不变。
- 验证包含 dayTimeline.test.cjs（跨午夜、重叠、缺时间、全分段）和 test_sport_metrics.py（实际容量、速度/踏频）及现有回归；未用真实饮食写入或用户缓存清理做测试。


## v1.27.0：单次肌群与香烟管理（2026-12-02）

WorkoutDetail 的 strength_summary 复用 enrich_strength，仅对当前 activity ID 统计，详情缓存升级 v5。缺失组明细明确显示不可计算，不伪造分布。抽烟板块存储 mydaily.cigarettes.v1；价格使用人民币整数分，剩余根数为非负整数，焦油单位 mg/支，未知价格和焦油保存 null。新增 key 纳入 durable 备份及严格恢复校验，不开启自动同步。

## v1.27.1：香烟快捷扣减与跑步摘要（2026-12-02）

两个香烟按钮使用同一扣减函数，读取最新存储，保存完成才更新 UI，互斥提交并禁止负库存。跑步摘要使用 avg_pace；最快一公里只取实际 1km lap（容许浮点误差），不以 max_pace、短尾段或长 lap 按比例估算。下方三列指标仅影响跑步，不改骑行或健身。用户本次明确不打包 IPA，启动 Expo Go 公网预览。

## v1.28.0：跑鞋成本排版、自行车价格与配件管理（2026-12-02）

跑鞋与自行车共用 `mydaily.gearPrices.v1` 存储购买价格（人民币整数分），卡片展示改为“每公里成本”使用主高亮字置于开头、后面紧跟小字购买价格。自行车新增 `mydaily.bikeAccessories.v1` 按佳明自行车 UUID 存储配件与更换记录（区分 `replacement` 配件更换与 `accessory` 随车配件，含名称、花费、日期与备注），纳入 `cloudData` 严格校验与普通 JSON 手动备份，清理佳明缓存不删除。功能版推送 `main` 同步触发未签名 Release IPA 构建（`macos-26-intel`），保持原 `com.ahmojin.mydaily`。

## v1.29.0：本机跑步计划与待办整理（2026-12-02）

详见 [本机跑步计划](running-plan.md)。本机计划纳入普通JSON备份，使用现有同步存储的版本记录，但不启用云同步。骑行原始FIT细采样分段替代整圈均值，详情缓存v6。健身双卡与月度内部滚动、香烟成功扣减反馈、装备价格同行与独立警告、跑骑摘要统一同步完成。

本版开发来源 Codex / GPT-6 / 推理强度未提供，来源为当前会话系统身份；不沿用历史模型。发布统一先Expo，只有用户明确“可以构建IPA”才手动运行构建，本版不构建IPA；此规则优先于上文旧版自动构建说明。

## v1.30.0：内置桌面图标（2026-12-03）

用户提供的11款图案经本机 Photo Smart Crop 裁为正方形，原图与1024像素裁剪成品留在本机，仓库仅包含去除元数据的256像素选择页预览及120/180像素原生图标。`MyDailyAppearance` 本地 Expo 模块由 autolinking 加载，podspec 的 `s.resources` 将 `MyDailyPhotoNN@2x/@3x.png` 放到主应用 bundle；app.json 的 CFBundleIcons.CFBundleAlternateIcons 以 Photo01–Photo11 注册。默认图标标识为 default，原生调用转换为 nil。选择页读取 UIApplication.alternateIconName，并在系统回调成功后读取实际状态；切换请求互斥，回到前台重新读取。图标偏好属于当前安装的系统状态，不自动随个人备份恢复或远程写入。Expo Go/非iOS仅显示预览。

桌面实际切换必须在包含原生模块的新IPA上验证。Windows 无法执行iOS原生编译，检查使用 Expo 配置解析、autolinking、资源尺寸/引用与服务分支测试；发布仍先提供Expo，用户明确要求才构建IPA。自签时沿用原 bundleIdentifier，原始截图和本机裁剪路径不打包。
