# 订阅周期与买断（v1.20.0）

BillingCycle 保留 weekly/monthly/quarterly/semiannual/yearly 原值，新增 custom/lifetime。custom 使用 cycleCount（1–999 整数）和 cycleUnit（month/year）；起始日保留原始锚点，月底与闰年用目标月最后一天截断，不累积日期漂移。所有日期、月均折算、周期文案统一由 subscriptionBilling.ts 计算。不要在组件中再写周期推算。

买断价格为一次性金额，平均月成本 = 价格 / max(1, 实际已使用天数 / (365.25/12))。日期按本地日历日计算，起始日当天按不足一个月处理，未来起始日显示尚未开始，不计算均摊。界面注明约每月 30.44 天与不足一月按一月。toMonthlyCny 对买断返回 0，固定续费预算及首页到期提示均排除买断；卡片单独显示原币种的买断平均月成本。

订阅元数据保持原有备注前后缀格式，追加 cycleCount/cycleUnit，可通过 JSON 及加密 iCloud 文件夹恢复。买断在系统提醒事项保存已完成、无闹钟的元数据，读取时专门允许此类型的已完成记录，方便仅使用提醒事项同步的用户恢复买断记录；转换回周期订阅时重新开启相应到期提醒。旧客户端无法理解新周期，跨设备使用新类型时应同步升级客户端。

运行 node mobile/tests/subscriptionBilling.test.cjs 验证自定义月/年、月底/闰年原始锚点、远期历史日期、按周日期、无效输入、买断均摊、提醒转换和备注恢复。测试通过不代表真实 iCloud 账户的提醒到账已验证。
