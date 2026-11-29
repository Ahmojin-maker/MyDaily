# MyDaily 项目协作规范 (Always-On Workspace Rules)

## 版本号与更新记录强制规范
每次对本项目（`mobile/` 前端或 `backend/` 后端）进行任何代码修改、功能新增、界面调整或问题修复时，**必须在同一次提交/修改中同步执行以下步骤**：

1. **递增版本号**（遵循语义化版本 `X.Y.Z`：新增功能升 `Y`，修复或微调升 `Z`），保持以下位置版本号完全一致：
   - `CHANGELOG.md`（顶部新增最新版本小节，写明日期与修改内容）
   - `mobile/src/version.ts`（更新 `APP_VERSION` 并在 `CHANGELOG_HISTORY` 数组最前面插入本次更新摘要，确保手机端「设置」内可实时查看）
   - `mobile/app.json`（`expo.version`）
   - `mobile/package.json`（`version`）
   - `backend/server.py`（`FastAPI(..., version=...)`）
2. **向用户汇报时**，明确告知本次升级后的新版本号（例如 `已更新至 v1.4.1`）。

## 训记数据读取

处理用户主动要求的训记饮食、训练、身体或计划查询时，使用 MyDaily 的只读接口。连接方式与本机凭据位置见 [训记接口备忘](docs/xunji-api.md)。
