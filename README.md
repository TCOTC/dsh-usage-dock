# dsh-usage-dock

在 DeepSeek Harness 输入框下方显示当前会话连同其全部子 agent 的费用估算。每条模型回复按**发生时刻**的时段价格和**当时的模型**计价，因此跨时段、切换模型的会话也不会整段套用当前档位。

- 高峰时段为北京时间法定工作日的 9–12、14–18；使用法定节假日与调休日历。
- 优惠时段为其余时间，按高峰价的一半计费。
- 插件以独立条目注册到 `conversation.composer.dock`，不读取或改写官方控件的 DOM。
- 弹层只展示总额与三项费用明细；标题旁的信息按钮在悬浮或键盘聚焦时说明计价规则、当前会话适用时段和统计口径，不把说明文字常驻在面板下方。
- 主会话的总费用会自动递归汇总 `subagentCatalog` 中所有带 DSH 会话投影的后代（含嵌套）；子 agent 运行或继续工作时，费用随客户端已有的投影推送实时更新。工具提示会单独列出其中子 agent 的数量与合计金额。
- 只展示完整的合计：仍有子 agent 投影在加载时显示“费用计算中…”，有子会话的投影不可读、供应商未定价，或含无法用 DSH 投影计价的外部 provider 子 agent 时显示“费用暂不可用”（悬停标题给出原因），不显示可能偏小的局部金额。
- fork 出来的会话会继承父级已完成轮次的事件副本。这些副本已经由原会话计费，因此不计入继承者的费用，汇总整棵树时也不会重复计算。
- 费用是估算值，不是 DeepSeek 账单；实际扣费以官方为准。

## 兼容性

- 已验证的 DSH：`0.3.0-rc.4`
- 兼容要求：`engines.dsh: ^0.3.0-rc.4`
- 当前价格表：DeepSeek Flash 未缓存输入 ¥2、缓存读取 ¥0.04、输出 ¥8（每百万 token，高峰价）；Pro 对应 ¥9 / ¥0.3 / ¥27。价格在 `lib/cost.js` 的 `PRICES` 中维护；调整价格后需要递增该投影的 `STATE_VERSION`，使旧检查点失效。

## 实现

- `lib/cost.js`：纯 fold。注册为 `usageCostDock` 会话投影，与内置 `tokenUsage` 一样处理 `assistant/attempt`、流内 usage 样本、最终回复替换流式样本以及 `llm/retry-started`；同时按每条回复自己的模型与时间累计高峰/优惠时段费用。状态记录 `inheritedEventCount` 并跳过 fork 继承的前缀事件，使每个会话的视图只代表它自己的增量花费。
- `lib/index.js`：只负责注册投影，不再注册 HTTP 路由、不轮询、不写诊断日志。
- `lib/client.js`：用 `useProjection('usageCostDock')` 读取当前会话自身的费用，用标准 `useSessions` 与 `useProjection('subagentCatalog')` 递归发现子会话并汇总各自的 `usageCostDock` 视图；尚未显式读取过的子会话通过 `sessions.refreshProjections(id)` 加载完整投影，之后由 Host control stream 的投影帧持续更新。通过 DSH locale 服务提供中英文文案，并跟随 `ui-chat.performanceUsage`：简洁模式只显示不可点击的读数（标题和读屏文本说明含多少个子 agent），详细模式才显示对话框。
- `lib/calendar.js`：法定工作日日历缓存与高峰/优惠时段判断。`DSH_USAGE_DOCK_CALENDAR=off` 可禁用联网更新，`DSH_USAGE_DOCK_CALENDAR_BASE` 可指定镜像。

## 测试

```sh
node --test
```

测试覆盖高峰/优惠时段与跨模型计费、流式样本替换、重试、fork 继承前缀去重、未知供应商隐藏、子 agent 树汇总与不完整树诊断、金额分配与缓存命中显示。实时界面验证在 Windows Desktop 的 DSH `0.3.0-rc.4` 完成。

## 已知边界

- `mode: 'external'` 的委派（由外部 provider 管理、没有 DSH 会话投影）没有可读取的 DSH token 用量。它们不会让主会话静默少算：目录里出现这类子 agent 时，主读数显示“费用暂不可用”。
- 子 agent 只有在它的会话投影可读后才参与合计；加载中显示“费用计算中…”，不完整或不可用时显示“费用暂不可用”，而不是显示少算的金额。
