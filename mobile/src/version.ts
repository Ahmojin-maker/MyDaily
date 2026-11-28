export const APP_VERSION = '1.9.0';

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  changes: string[];
}

export const CHANGELOG_HISTORY: ChangelogEntry[] = [
  {
    version: '1.9.0',
    date: '2026-11-28',
    title: '新增 Subfolio 付费订阅管家与 iCloud 云存储',
    changes: [
      '支持记录订阅日期/周期/分类，自动推算下次续费日、月均总支出与分类占比',
      '支持提前 1/3/5/7 天锁屏提醒，临期续费自动在首页「今天的重点」预警',
      '真实 iCloud 账户实时同步（换机自动恢复）+ 支持导出/导入 iCloud 云盘备份文件',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-11-28',
    title: '跑步全维详情页：路线地图、分段与四大曲线',
    changes: [
      '点击任意运动弹出全屏详情：支持国内精准纠偏的苹果地图 GPS 跑步路线',
      '新增有氧/无氧训练效果评分条与高阶跑步动态（步幅/触地时间/垂直振幅/步频/功率）',
      '新增每公里分段配速步态表，以及配速曲线、心率曲线、海拔曲线与心率五区间图',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-11-28',
    title: '全量佳明进阶指标与快捷指令三端同步体重',
    changes: [
      '运动记录支持点击展开 Z1~Z5 五色心率区间条与力量训练每组动作重量',
      '新增训练恢复小时数、急性负荷、5K/10K/半马/全马成绩预测、午睡与久坐时长',
      '新增跑鞋寿命里程进度条（如特步 破茧之刃）及 +250ml/+500ml 一键喝水直写佳明',
      '记体重接入 iOS 快捷指令自动传参直写苹果健康，免付费证书同步训记 App',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-11-28',
    title: '佳明运动同步、减脂记体重与 AI 额度上限锁',
    changes: [
      '同步佳明跑步/骑行/力量训练记录，自动混排进「今天的时段」与佳明运动卡片',
      '新增减脂热量总消耗 (TDEE) 看板与记体重直写佳明（可联动苹果健康→训记）',
      '新增 Google AI Studio 每日免费额度硬上限熔断锁（默认15次/天，超限自动停用）',
    ],
  },
  {
    version: '1.5.1',
    date: '2026-11-28',
    title: '修复云端容器依赖与内置默认云地址',
    changes: [
      '补齐 requirements.txt 中的 python-multipart 依赖，修复 Render 部署启动',
      '内置 https://mydaily-backend.onrender.com 为默认云端地址',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-11-28',
    title: '免费云端 24h 部署与安全口令锁',
    changes: [
      '支持 Render 免费 Docker 云部署 + cron-job 24小时防休眠保活',
      '新增佳明免登录凭证云端注入与 API_SECRET_TOKEN 隐私安全锁',
      '新增 GitHub Actions 免 Mac 一键云编译独立 iOS 安装包 (.ipa) 工作流',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-11-28',
    title: '版本管理与内置更新记录',
    changes: [
      '建立版本号递增与 CHANGELOG 更新规范',
      '设置面板新增当前版本号徽章与历次更新日志查看',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-11-28',
    title: 'iOS 液态玻璃与 120Hz 原生动画',
    changes: [
      '底部导航栏与顶栏按钮升级苹果原生 Liquid Glass 液态玻璃材质与滑动胶囊',
      '全局卡片接入 Reanimated 120Hz 物理弹簧按压回弹与丝滑展开过渡',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-11-28',
    title: '佳明早安睡眠基线范围检测',
    changes: [
      '新增夜间 HRV、睡眠心率、呼吸频率、皮肤温度与血氧个人基线对比滑条',
      '新增早安训练准备度、睡眠充能及建议睡眠时长，并同步接入 Gemini 分析',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-11-28',
    title: '键盘避让修复与 5G 流量穿透',
    changes: [
      '修复新建提醒事项与设置弹窗拉起输入法时的键盘遮挡问题',
      '打通手机纯 5G 流量直连电脑宽带双通道穿透与一键启动脚本',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-11-27',
    title: 'MyDaily 初始版本上线',
    changes: [
      '打通佳明中国区全量健康数据、苹果原生日历与提醒事项双向同步',
      '接入 Google AI Studio (gemini-3.8-flash) 每日管家总结与语音速记提取待办',
    ],
  },
];
