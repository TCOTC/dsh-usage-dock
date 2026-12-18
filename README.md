# dsh-usage-dock

在 DeepSeek Harness 输入框下方显示本会话的费用估算。每条模型回复按**发生时刻**的时段价格和**当时的模型**计价，因此跨时段、切换模型的会话也不会整段套用当前档位。

- 高峰时段为北京时间法定工作日的 9–12、14–18；使用法定节假日与调休日历。
- 优惠时段为其余时间，按高峰价的一半计费。
- 插件以独立条目注册到 `conversation.composer.dock`，不读取或改写官方控件的 DOM。
- 弹层只展示总额与三项费用明细；标题旁的信息按钮在悬浮或键盘聚焦时说明计价规则、当前会话适用时段和统计口径，不把说明文字常驻在面板下方。
- 费用是估算值，不是 DeepSeek 账单；实际扣费以官方为准。

## 兼容性

- 已验证的 DSH：`0.3.0-rc.4`
- 兼容要求：`engines.dsh: ^0.3.0-rc.4`
- 当前价格表：DeepSeek Flash 未缓存输入 ¥2、缓存读取 ¥0.04、输出 ¥8（每百万 token，高峰价）；Pro 对应 ¥9 / ¥0.3 / ¥27。价格在 `lib/cost.js` 的 `PRICES` 中维护；调整价格后需要递增该投影的 `STATE_VERSION`，使旧检查点失效。

## 实现

- `lib/cost.js`：纯 fold。注册为 `usageCostDock` 会话投影，与内置 `tokenUsage` 一样处理 `assistant/attempt`、流内 usage 样本、最终回复替换流式样本以及 `llm/retry-started`；同时按每条回复自己的模型与时间累计高峰/优惠时段费用。
- `lib/index.js`：只负责注册投影，不再注册 HTTP 路由、不轮询、不写诊断日志。
- `lib/client.js`：通过 `useProjection('usageCostDock')` 读取已经算好的费用，通过 DSH locale 服务提供中英文文案，并跟随 `ui-chat.performanceUsage`：简洁模式只显示不可点击的读数，详细模式才显示对话框。
- `lib/calendar.js`：法定工作日日历缓存与高峰/优惠时段判断。`DSH_USAGE_DOCK_CALENDAR=off` 可禁用联网更新，`DSH_USAGE_DOCK_CALENDAR_BASE` 可指定镜像。

## 测试

```sh
node --test
```

测试覆盖高峰/优惠时段与跨模型计费、流式样本替换、重试、未知供应商隐藏、金额分配与缓存命中显示。实时界面验证在 Windows Desktop 的 DSH `0.3.0-rc.4` 完成。
