export const APP_VERSION = '1.29.0';

export interface DevelopmentAttribution {
  platform: string;
  model: string;
  reasoning: string;
  source: string;
}

export interface ChangelogEntry {
  development: DevelopmentAttribution[];
  version: string;
  date: string;
  title: string;
  changes: string[];
}

export const CHANGELOG_HISTORY: ChangelogEntry[] = [
  {
    version: "1.29.0",
    date: "2026-12-02",
    development: [
      {
        platform: "Codex",
        model: "GPT-6",
        reasoning: "未提供",
        source: "当前会话系统身份；具体型号与推理强度未提供",
      },
    ],
    title: "本机跑步计划与运动体验整理",
    changes: [
      "新增本机丹尼尔斯跑步计划：近期成绩估算 VDOT 与 E/M/T/I/R 配速，按训练日、周跑量和目标日期生成可预览计划，支持调整日期、跳过、确认完成和关联佳明候选记录。",
      "跑步计划置于最佳成绩后、装备前；待执行训练以计划标识进入生活日历及日时间轴，保存在本机并纳入普通 JSON 备份与严格恢复校验。",
      "骑行每公里分段从原始 FIT 距离、时间、暂停和踏频采样重建，不按整圈均值分摊；缺失或稀疏记录明确提示，保留最后不足一公里尾段。",
      "跑步详情三列摘要字号缩小；骑行摘要统一为最快完整一公里速度、平均心率、最大心率。",
      "健身标题简化，本周锻炼时长与月回顾拆成两个小卡；本周次数时长移入周卡，月度训练记录默认显示本月、限定高度并支持内部滚动。",
      "香烟扣减成功显示“严肃充碳”或“都是哥们”淡入淡出动画；抽烟板块移到饮食下方。",
      "装备陪伴次数与价格同行显示，80% 里程提醒另起一行。",
      "发布默认仅 Expo 预览；本版未触发 IPA 构建。",
    ],
  },

  {
  "version": "1.28.0",
  "date": "2026-12-02",
  "development": [
    {
      "platform": "Antigravity",
      "model": "Gemini 4 Neon",
      "reasoning": "Medium",
      "source": "当前会话系统配置"
    }
  ],
  "title": "每公里成本排版优化、自行车价格与配件管理",
  "changes": [
    "跑鞋与自行车价格行将“每公里成本”改为高亮主字置于开头，后面紧跟小字显示购买价格。",
    "自行车支持设置购买价格并自动计算每公里成本，支持 0 元免费与留空清除。",
    "自行车新增配件与更换记录管理：支持记录内胎、外胎、后拨等配件更换情况与花费，以及码表、码表架等随车配件，并统计累计花费；数据保存在本机并纳入普通 JSON 手动备份与恢复校验。"
  ]
},
  {
  "version": "1.27.1",
  "date": "2026-12-02",
  "development": [
    {
      "platform": "Codex",
      "model": "GPT-6",
      "reasoning": "未提供",
      "source": "当前会话系统身份；具体型号与推理强度未提供"
    }
  ],
  "title": "香烟库存快捷扣减与跑步数据排版",
  "changes": [
    "每种香烟新增“抽一根”“散一根”按钮，均从最新本地库存扣减一根；库存为 0 或保存期间禁用，防止负库存与重复提交，沿用普通 JSON 手动备份。",
    "跑步详情地图下方将移动配速改为真实平均配速；下方仅保留最快一公里配速、平均心率和最大心率，以三列对齐展示。最快一公里取实际完整公里分段，缺失时显示 --，不使用瞬时最快配速或不足一公里的尾段。",
    "本次为已有功能小改进，仅递增补丁版本；按用户要求使用 Expo 预览，不重新打包 IPA。"
  ]
},
  {
  "version": "1.27.0",
  "date": "2026-12-02",
  "development": [
    {
      "platform": "Codex",
      "model": "GPT-6",
      "reasoning": "未提供",
      "source": "当前会话系统身份；具体型号与推理强度未提供"
    }
  ],
  "title": "本次训练肌群分布与香烟管理",
  "changes": [
    "健身单次记录详情新增正背面肌群训练分布、本次锻炼部位和细分肌群容量，复用佳明有效动作组的重量 × 次数统计，仅展示本次参与的肌群。",
    "体重饮食新增抽烟板块，可添加、编辑和删除香烟名称／品牌、剩余根数、购买价格及每支焦油含量；价格与焦油含量支持留空，零库存与免费价格正确保留。",
    "香烟信息仅保存在本机，纳入普通 JSON 手动备份和恢复校验，不启用自动云同步；保持原应用标识并构建未签名 IPA。"
  ]
},
  {
  "version": "1.26.0",
  "date": "2026-12-02",
  "development": [
    {
      "platform": "Codex",
      "model": "GPT-6",
      "reasoning": "未提供",
      "source": "当前会话系统身份；具体型号与推理强度未提供"
    }
  ],
  "title": "单日生活时间轴与运动饮食体验优化",
  "changes": [
    "睡眠指标取消折叠，直接显示已同步指标。骑行详情统一以 km/h 展示速度，分段改为骑行踏频，柱状图与完整公里分段使用同一份数据；健身详情移除配速与公里分段。",
    "肌群训练分布增加大肌群和细分肌群的实际加权训练容量；删除每月回顾容量说明及最大重量上方的缺失数据提示。",
    "饮食圆环和餐次快捷图标缩小，餐次记录内可恢复或更新之前提供的训记 Skill 授权，沿用餐次自动同步与真实保存回执。",
    "为尚无过渡的餐次、待办视图、运动统计和肌群切换加入轻量淡入，保留之前减弱过的弹窗和地图动画。",
    "生活日历点击日期进入 24 小时时间轴，按实际起止时间展示睡眠、运动与手机日程；支持跨午夜、全天活动和重叠排列，缺少时间的记录单独列出。"
  ]
},
  {"version": "1.25.0", "date": "2026-12-02", "development": [{"platform": "Codex", "model": "GPT-6", "reasoning": "未提供", "source": "当前会话系统身份；具体型号与推理强度未提供"}], "title": "跑鞋价格与每公里成本", "changes": ["跑鞋新增自定义人民币购买价格：在跑鞋卡片点击价格行即可设置、修改或留空清除，支持免费价格 0，最多两位小数。", "按购买价格 ÷ 佳明累计使用公里计算每公里费用；里程更新时自动重新计算，无价格或有效里程时不显示虚构成本。保留装备照片、寿命进度、隐藏与排序。", "价格按佳明装备 UUID 单独保存在本机，并纳入普通 JSON 手动备份及旧格式恢复校验；清除佳明缓存不会删除跑鞋价格。", "本功能版构建未签名 IPA，同时带入 v1.24.1 至 v1.24.3 的醒目地图轨迹、健康卡片按压动画和自定义订阅结束日优先修正，保持原应用标识并支持覆盖安装。", "因当天 macOS ARM 容量错误，自动构建改用已验证可用的标准 macos-26-intel 机器，iPhone ARM64 编译目标不变；手动入口仍可选择 ARM 或 Intel，不使用收费的大型 runner。"]},
  {"version": "1.24.3", "date": "2026-12-02", "development": [{"platform": "Codex", "model": "GPT-6", "reasoning": "未提供", "source": "当前会话系统身份；具体型号与推理强度未提供"}], "title": "自定义订阅结束日优先", "changes": ["订阅填写自定义结束日后，订阅列表、编辑预览、首页剩余天数和系统到期提醒统一使用该日期，不再使用周期或续费记录推算日期；起始日期未知时也能显示到期倒计时。", "到期当天显示今天到期，过期显示已到期天数；过期订阅不再进入首页即将到期列表或重复安排提醒。清空结束日后恢复按周期推算。", "本次为既有订阅日期逻辑修正，仅递增补丁版本，不自动重打 IPA。"]},
  {"version": "1.24.2", "date": "2026-12-02", "development": [{"platform": "Codex", "model": "GPT-6", "reasoning": "未提供", "source": "当前会话系统身份；具体型号与推理强度未提供"}], "title": "恢复健康卡片按压动画", "changes": ["首页身体电量和心率卡片恢复与睡眠卡片相同的按压缩放动画（缩至 0.955 后回弹），点击仅有动画反馈，不跳转、不弹窗；睡眠仍可打开详情。", "本次为已有界面的交互微调，仅递增补丁版本，按规则不重新打包 IPA，随下一功能版安装包带入。"]},
  {"version": "1.24.1", "date": "2026-12-02", "title": "提高地图运动轨迹对比度", "development": [{"platform": "Codex", "model": "GPT-6", "reasoning": "未提供", "source": "当前会话系统身份；具体型号与推理强度未提供"}], "changes": ["地图日记的叠加运动轨迹改为高对比亮玫红（#FF2D6F），线宽由 3 增至 4，便于在蓝绿底图上辨认跑过的道路。", "单次运动详情地图与网页轨迹预览同步使用亮玫红；保留原有起终点标记及单次轨迹白色描边。", "本次为轨迹可读性界面调整，仅递增补丁版本，按规则不重新打包 IPA，随下一功能版安装包带入。"]},
  {"version": "1.24.0", "date": "2026-12-02", "development": [{"platform": "Codex", "model": "GPT-6", "reasoning": "未提供", "source": "当前会话系统身份；具体型号与推理强度未提供"}], "title": "启动提速、佳明缓存管理与健身折叠", "changes": ["启动优先展示本机健康、总结、订阅和运动缓存，各数据源独立更新；AI 总结不再阻塞首页，跑步/骑行历史改为进入页面时读取。", "设置新增佳明缓存管理：清除本机与后端运动列表、详情、轨迹、力量统计、运动日历和相关健康摘要，重新拉取佳明历史；保留登录、饮食、订阅及个人偏好。隔离清理前的在途响应，避免旧数据重新写入。", "细分肌群、各动作最大重量支持独立展开与折叠，可勾选折叠时仍保留的项目；偏好保存在本地并纳入手动备份。", "体重饮食页面移除第三块饮食记录卡片，通过营养圆环下方餐次入口查看、添加和移除食物，保留六种餐次及训记同步。", "首页身体电量和心率卡片取消跳转及按压效果；睡眠卡片打开所选日期的睡眠详情，显示时长、评分、入睡起床时间及睡眠阶段。", "订阅新增游戏分类，支持新建编辑、分类筛选、预算统计及备份恢复。功能版同步构建未签名 IPA，保持原应用标识和覆盖安装数据。"]},
  {"version": "1.23.0", "date": "2026-12-01", "development": [{"platform": "Codex", "model": "GPT-6", "reasoning": "未提供", "source": "当前会话系统身份；具体型号与推理强度未提供"}], "title": "订阅续费记录、饮食圆环与简化备份", "changes": ["订阅新增自定义结束日期，按含首尾日期计算订阅天数；结束日及之后停止续费提醒，结束的订阅不再计入固定月预算。", "订阅起始日和金额支持留空并明确标注未知，不猜测历史花费；新增本次续费付款日期、实际总价记录，保留历史价格、币种及合租份额，按最近续费日期推算下一周期。", "饮食页按参考图改为热量汇总、蛋白/碳水/脂肪/饮水四个圆环和六个快捷入口；可自设营养目标、记录或纠正当日饮水，保留六种餐次与食物查询、扫描、训记同步。", "手动备份改为普通 JSON 文件，无需密钥；兼容旧版加密备份恢复，营养目标、饮水及续费历史纳入备份，保留本地较新的修改与删除，不启用自动云同步。", "待办完成后默认隐藏，右上角可查看已完成事项并取消完成；读取系统历史已完成事项，保留文件夹筛选和苹果提醒事项回写。", "本功能版构建未签名 Release IPA，沿用原应用标识，支持同签名覆盖安装。"]},
  {"version": "1.22.0", "date": "2026-11-30", "development": [{"platform": "Codex", "model": "GPT-6", "reasoning": "未提供", "source": "当前会话系统身份；具体型号与推理强度未提供"}], "title": "本地手动加密备份与恢复", "changes": ["新增本地手动加密备份：在设置的“备份与恢复”中导出文件，可自行保存到文件、电脑或网盘，无需授权同步文件夹。", "新增选择备份文件恢复：验证密钥、解密及数据格式后逐条合并，保留本机较新的修改和删除；覆盖饮食、自定义食物、订阅、头像、筛选、装备偏好和连接设置。", "恢复密钥在首次导出时生成并保存在本机钥匙串，可显示复制；备份不上传服务器，换机恢复需同时保存文件与密钥。", "按用户选择保留本地数据，停止自动文件夹同步；不接入云端数据库，原有数据不清空。", "本功能版生成未签名 IPA，包含 v1.21.0 合租、月单位与去回弹调整；沿用原标识和签名覆盖安装。"]},
  {"version": "1.21.0", "date": "2026-11-30", "title": "订阅合租分摊与简洁弹窗动画", "development": [{"platform": "Codex", "model": "GPT-6", "reasoning": "未提供", "source": "当前会话系统身份；具体型号与推理强度未提供"}], "changes": ["订阅新增合租：按包含自己在内的总人数均摊整份价格，可编辑独享与合租；月度折算、分类预算、续费提醒和买断平均月成本均按本人份额计算。", "合租人数与原始总金额随加密云盘、提醒事项备注及 JSON 备份保存；旧订阅默认独享，支持 1 至 999 人且严格校验整数人数。", "自定义月／年周期的单位“个月”改为“月”。", "设置及所有共用编辑弹窗改为 220ms 无回弹滑入；地图底部面板与订阅列表调整同样去除弹簧回弹。", "本功能版本按规则构建未签名 IPA，应用标识及本机数据保持，使用原签名团队覆盖安装。"]},
  { version:'1.20.2',date:'2026-11-30',title:'修复文件夹选择窗口与授权线程',development:[{platform:'Codex',model:'GPT-6',reasoning:'未提供',source:'当前会话系统身份；具体型号与推理强度未提供'}],changes:["针对目录选择页“打开”无响应：原生选择器改用独立 UIWindow 承载，隔离 React Native 设置弹窗的展示与关闭生命周期。", "目录安全范围访问与书签生成全部转至后台，在访问文件提供器前关闭选择器并恢复原窗口；取消、错误与关闭回调保持只完成一次。", "补充原位文档访问声明；独立包缺少目录原生接口时明确提示覆盖安装，不再静默退回旧选择器。", "按本次明确要求手动构建 v1.20.2 修复 IPA，包含 v1.20.1 的设置分组与版本历史整理；应用标识不变，沿用原签名覆盖安装。真机文件提供器行为仍需安装后复测。"]},
  { version:'1.20.1', date:'2026-11-30',
    development:[{platform:'Codex',model:'GPT-6',reasoning:'未提供',source:'当前会话系统身份；具体型号与推理强度未提供'}],
    title:'整理设置分组与版本历史',
    changes:["设置整理为连接、云同步、个性化、第三方接入、版本更新五个入口；后端地址与访问口令移至连接，iCloud 目录与密钥移至云同步，训记 Agent 连接移至第三方接入。", "版本更新页始终展示当前版本号、更新内容和开发模型；历史版本默认折叠，支持展开列表及逐版展开详情。", "按用户确认暂缓桌面名称修改与内置图标切换，个性化页保留默认外观展示与后续说明；连接口令默认隐藏并支持手动显示。", "本次属于设置界面整理，仅递增补丁版本；沿用 v1.20.0 功能版 IPA 构建，本补丁在 Expo 预览生效，下次功能版 IPA 一并带入。"],
  },
  { version:'1.20.0', date:'2026-11-30',
    development:[{platform:'Codex',model:'GPT-6',reasoning:'未提供',source:'当前会话系统身份；具体型号与推理强度未提供'}],
    title:'订阅自定义周期与买断月均成本',
    changes:["订阅周期新增自定义数量与月/年单位，可设置每两个月、四个月、两年、三年等；同步续费日期、月度折算和锁屏提醒。", "新增买断类型：记录一次性金额与起始日，显示截至今天的平均月成本；按实际天数折算每月 30.44 天，不足一个月按一个月，未来起始日暂不计算。", "买断不计入固定续费预算、不参与即将续费提醒；iCloud 提醒事项中以无闹钟的已完成元数据记录保留恢复能力，现有订阅可编辑为买断。", "自定义周期字段随加密云盘、提醒事项备注、JSON 导入导出保存；修正月底与闰年续费计算，严格校验起始日期及周期数量。", "本功能版包含 v1.19.1 / v1.19.2 的自签 IPA 文件夹选择授权修复，并按功能版规则自动生成新 IPA；优先同签名覆盖安装，保留本地缓存。"],
  },
  { version: '1.19.2', date: '2026-11-30',
    development: [{platform:'Codex',model:'GPT-6',reasoning:'未提供',source:'当前会话系统身份；具体型号与推理强度未提供'}],
    title: '兼容文件选择器自动关闭回调',
    changes: ["补齐系统文件选择器已自动关闭或正在关闭的回调分支，确保授权流程只完成一次，不再依赖重复 dismiss 的动画回调。"],
  },
  { version: '1.19.1', date: '2026-11-30',
    development: [{platform:'Codex',model:'GPT-6',reasoning:'未提供',source:'当前会话系统身份；具体型号与推理强度未提供'}],
    title: '修复自签包 iCloud 文件夹确认与授权',
    changes: ["修复自签 IPA 的 iCloud 目录选择流程：改用独立原生目录选择器，保留回调代理并显式关闭界面后再生成授权书签。", "授权与云盘文件操作移至独立队列；增加选择、读取、写入阶段提示及超时反馈，避免一直显示连接中。", "新目录先将密钥存入钥匙串再创建同步标识，读写超时后可安全重试；本机数据与原有同步文件保持兼容。", "本次为原生问题修复，版本按补丁递增；为修复已安装 IPA 的选择器，本次手动补打修复包，后续仍沿用功能版自动打包、补丁默认不打包规则。"],
  },
  {
    version: '1.19.0', date: '2026-11-30',
    development: [{platform: 'Codex', model: 'GPT-6', reasoning: '未提供', source: '当前会话系统身份；具体型号与推理强度未提供'}],
    title: 'iCloud 文件夹同步与功能版 IPA 自动构建',
    changes: ["新增 iCloud 云盘文件夹同步：离线保存后同步，覆盖饮食记录、自定义食物、订阅、头像、待办筛选、装备偏好和连接设置。", "同步文件使用 AES-GCM 加密；按记录合并并保留删除标记，迁移原有本机数据，避免旧设备覆盖整份日记；同步密钥保存在钥匙串。", "Expo 预览支持选择文件夹后同步，自签独立包加入文件夹授权书签；设置显示真实写入状态、重试与停止同步，云盘上传由系统完成。", "固化 IPA 规则：第二位功能版本变化时自动构建自签用未签名 IPA；第三位补丁更新跳过构建，继续使用 Expo 预览。"],
  },
  {
    version: '1.18.0',
    date: '2026-11-30',
    development: [{ platform: 'Codex', model: 'GPT-6', reasoning: '未提供', source: '当前会话系统身份；具体型号与推理强度未提供' }],
    title: '生活日历与体重饮食入口',
    changes: ["心率卡片保持排版，大字显示当前最近同步心率，小字显示静息心率。", "底栏依次调整为今天、体重饮食、运动、待办、订阅。", "新增生活日历：可跳转历史年月，逐日显示跑步和骑行距离、健身容量以及手机日历活动和地点，选择任意过去日期回看首页。", "为日期切换加入异步结果隔离，避免较早请求覆盖所选日期；运动日历支持本机离线缓存，缺少训练明细时标注未知容量。"],
  },
  {
    version: '1.17.9',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.1 Sol',
        reasoning: '未提供',
        source: '当前会话模型标识；推理强度未暴露',
      },
    ],
    title: '精简佳明页与展开睡眠指标',
    changes: [
      '首页昨晚睡眠指标默认展开；佳明页移除睡眠指标、运动记录、睡眠结构、日常步数与饮水卡片，热量恢复说明分行显示。',
    ],
  },
  {
    version: '1.17.8',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.1 Sol',
        reasoning: '未提供',
        source: '当前会话模型标识；推理强度未暴露',
      },
    ],
    title: '自定义装备显示与排序',
    changes: [
      '装备寿命卡片支持选择显示的装备和上下排序，跑步与骑行各自保存本机设置；移除卡片中多余的裸空格。',
    ],
  },

  {
    version: '1.17.7',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.1 Sol',
        reasoning: '未提供',
        source: '当前会话模型标识；推理强度未暴露',
      },
    ],
    title: '记录开发模型与迭代规则',
    changes: [
      '补齐历次开发模型、推理强度与信息来源，在手机设置展示，并固化补丁版本规则及跨 Agent 交接规范。',
    ],
  },
  {
    version: '1.17.6',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '补充悬浮 Dock 更新记录',
    changes: [
      '补记 v1.3.0 液态玻璃底栏的悬浮 Dock、底部留白、圆角与滑动胶囊设计。',
    ],
  },
  {
    version: '1.17.5',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '恢复最佳成绩卡片位置',
    changes: [
      '将我的最佳成绩卡片恢复到本周跑步与本月回顾下方，保留成绩预测切换。',
    ],
  },
  {
    version: '1.17.4',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '合并最佳成绩与预测',
    changes: [
      '将佳明跑步成绩预测合并到跑步页前部的我的最佳成绩卡片，可切换目前最佳成绩与成绩预测，默认展示目前最佳成绩。',
    ],
  },
  {
    version: '1.17.3',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '修复文字渲染警告',
    changes: [
      '修复运动记录可选指标为0时，条件渲染将数字直接输出到容器而触发文字渲染警告的问题。',
    ],
  },
  {
    version: '1.17.2',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '细化人体肌群图',
    changes: [
      '采用 MIT 开源精细人体矢量素材，细分16个肌群区域，支持点选名称和组数，并按佳明动作名称映射细分肌群。',
    ],
  },
  {
    version: '1.17.1',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '合并动作重量纪录',
    changes: [
      '合并健身最大重量纪录中的同义动作名称，卧推统一为平板杠铃卧推，每个动作只显示一条最大重量及对应训练。',
    ],
  },
  {
    version: '1.17.0',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '健身容量与肌群统计',
    changes: [
      '健身新增本周时长、按重量乘次数着色的月历、周月年肌群分布与人体示意图，以及可打开原训练的动作最大重量纪录。',
    ],
  },
  {
    version: '1.16.0',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '健身与运动导航',
    changes: [
      '运动页新增佳明力量训练，支持查看累计时长、本周训练和每月记录，点击进入动作组数明细；点击底栏运动默认进入跑步，使用顶部切换三种运动。',
    ],
  },
  {
    version: '1.15.1',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '装备展示与运动切换',
    changes: [
      '按类型把装备寿命卡片移至跑步或骑行页，读取佳明装备图片并提取进度条主色；修复重复点击运动无响应，新增页内切换。',
    ],
  },
  {
    version: '1.15.0',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '运动与骑行',
    changes: [
      '底栏合并为运动，可选择跑步或骑行；骑行支持生涯里程、时长、城市足迹、周报、月历回顾和最佳成绩。跑步周报更名为本周跑步。',
    ],
  },
  {
    version: '1.14.3',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '清理跑步页面检查警告',
    changes: ['修复跑步页面月份数组依赖和日历数组类型写法的两条 lint 警告。'],
  },
  {
    version: '1.14.2',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '精简跑步首页',
    changes: ['移除地图日记独立卡片，通过跑过城市进入足迹地图。'],
  },
  {
    version: '1.14.1',
    date: '2026-11-30',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.0 Sol',
        reasoning: 'Medium',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '首页重点待办筛选',
    changes: ['首页「今天的重点」可独立筛选待办文件夹，并记住本机选择。'],
  },
  {
    version: '1.14.0',
    date: '2026-11-29',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.2 Astra',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '饮食记录自动同步训记',
    changes: ['新增饮食记录保存后自动同步至训记，支持断网重试与同步状态显示。'],
  },
  {
    version: '1.13.0',
    date: '2026-11-29',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.2 Astra',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '训记 Agent 连接',
    changes: [
      '在设置中获取训记只读连接，支持通过 MCP 或 HTTP 查询饮食、食物、训练、身体记录与模板。',
    ],
  },
  {
    version: '1.12.0',
    date: '2026-11-29',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.2 Astra',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '每日饮食记录',
    changes: [
      '减脂体重页新增六类餐次、食物营养查询、标签扫描和自建食物，按克数统计每日摄入。',
    ],
  },
  {
    version: '1.11.4',
    date: '2026-11-29',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.2 Astra',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '调整跑步分段距离',
    changes: [
      '分段数据表支持按 1、2、3、5、10、20 公里汇总，保留最后不足一段的距离。',
    ],
  },
  {
    version: '1.11.3',
    date: '2026-11-29',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.2 Astra',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '待办文件夹显示设置',
    changes: ['可在待办页选择显示哪些提醒事项文件夹，并在本机记住选择。'],
  },
  {
    version: '1.11.2',
    date: '2026-11-29',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.2 Astra',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '地图日记全屏浏览',
    changes: ['下拉城市面板查看全屏地图，上拉底部手柄恢复列表。'],
  },
  {
    version: '1.11.1',
    date: '2026-11-29',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.2 Astra',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '月度回顾方格',
    changes: ['按月历实际宽度绘制等宽等高的跑量方格。'],
  },
  {
    version: '1.11.0',
    date: '2026-11-29',
    development: [
      {
        platform: 'Codex',
        model: 'GPT-6.2 Astra',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '待办分类与跑步回顾',
    changes: [
      '待办按苹果列表分组，可在顶部切换语音备忘录。跑步新增分段双视图、月历回顾、自选头像、城市轨迹叠加和可点开的佳明个人纪录。',
    ],
  },
  {
    version: '1.10.1',
    date: '2026-11-29',
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '修复 Expo Go 真机日历、提醒事项与 iCloud 订阅同步报错',
    changes: [
      '切换至全环境兼容的 expo-calendar/legacy 原生 EventKit 接口，修复 Expo Go 下 TypeError 警告',
      '优化提醒事项勾选与更新逻辑，确保标题、备注与到期闹钟在双向同步时完整保留',
    ],
  },
  {
    version: '1.10.0',
    date: '2026-11-29',
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '新增跑步汇总与点亮城市地图日记 · 修复键盘遮挡与小白条沉浸',
    changes: [
      '底栏重排：将「待办 + 语音速记」融合为一页，新增专属「🏃 跑步」汇总栏',
      'Sigma 风格生涯跑量看板：含「本周运动」柱状图、「月度回顾」日历热力矩阵与历月跑步汇总切换',
      '新增「地图日记 · 已跑过地区」：暗色地图自动点亮跑过的城市路线气泡与城市邮戳纪念卡',
      '订阅管家新增日区「日元 (JP¥)」币种折算；每日 AI 免费调用上限提升至 30 次',
      '全局封装 KeyboardAwareSheet 彻底解决输入法遮挡输入框，并完成全场景底部小白条沉浸适配',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-11-28',
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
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
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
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
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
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
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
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
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '修复云端容器依赖与内置默认云地址',
    changes: [
      '补齐 requirements.txt 中的 python-multipart 依赖，修复 Render 部署启动',
      '内置 https://mydaily-backend.onrender.com 为默认云端地址',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-11-28',
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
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
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '版本管理与内置更新记录',
    changes: [
      '建立版本号递增与 CHANGELOG 更新规范',
      '设置面板新增当前版本号徽章与历次更新日志查看',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-11-28',
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: 'iOS 液态玻璃与 120Hz 原生动画',
    changes: [
      '底部导航栏与顶栏按钮升级苹果原生 Liquid Glass 液态玻璃材质与滑动胶囊',
      '补记悬浮 Dock：独立圆角胶囊、左右与底部留白、玻璃质感与柔和阴影；现存最早 v1.5.0 Git 快照已包含该布局',
      '全局卡片接入 Reanimated 120Hz 物理弹簧按压回弹与丝滑展开过渡',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-11-28',
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '佳明早安睡眠基线范围检测',
    changes: [
      '新增夜间 HRV、睡眠心率、呼吸频率、皮肤温度与血氧个人基线对比滑条',
      '新增早安训练准备度、睡眠充能及建议睡眠时长，并同步接入 Gemini 分析',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-11-28',
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: '键盘避让修复与 5G 流量穿透',
    changes: [
      '修复新建提醒事项与设置弹窗拉起输入法时的键盘遮挡问题',
      '打通手机纯 5G 流量直连电脑宽带双通道穿透与一键启动脚本',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-11-27',
    development: [
      {
        platform: 'Antigravity',
        model: '4 carbon',
        reasoning: 'High',
        source: '用户提供的历史开发信息',
      },
    ],
    title: 'MyDaily 初始版本上线',
    changes: [
      '打通佳明中国区全量健康数据、苹果原生日历与提醒事项双向同步',
      '接入 Google AI Studio (gemini-3.8-flash) 每日管家总结与语音速记提取待办',
    ],
  },
];
