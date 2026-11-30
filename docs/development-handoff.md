# 开发交接与版本规则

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
