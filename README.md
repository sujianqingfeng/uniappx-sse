# hens-sse

用于 uni-app / uni-app x 的跨端流式 HTTP 请求插件，支持 SSE、JSONL / NDJSON、按行文本流和原始文本流，适用于 AI 流式输出、实时消息、日志流等场景。

当前版本：**2.0.3**。变更见 [changelog](uniapp-sse-playground/uni_modules/hens-sse/changelog.md)，安装与接入示例见 [插件使用文档](uniapp-sse-playground/uni_modules/hens-sse/readme.md)。

## 官方入口

- [uniappx.dev 插件详情页](https://uniappx.dev/plugins/24687/)
- [DCloud 插件市场](https://ext.dcloud.net.cn/plugin?id=24687)
- [uniappx.dev 插件工坊](https://uniappx.dev/plugins/)

## 仓库结构

```text
uniapp-sse-playground/       # 传统 uni-app 示例
  uni_modules/hens-sse/      # 插件主源码与发布文档
uniappx-sse-playground/      # uni-app x 示例
  uni_modules/hens-sse/      # 由脚本同步的同版插件
sse-uniapp-v3-demo/          # 早期 Vue3 示例
  uni_modules/hens-sse/      # 由脚本同步的同版插件
sse-server/                  # 本地流式 HTTP 测试服务
tests/                       # 解析器、Web、UTF-8 与原生验收入口
scripts/                     # 插件同步等维护脚本
docs/                        # 平台构建说明及验证记录
```

`uniapp-sse-playground/uni_modules/hens-sse` 是唯一手工维护的插件源码。修改后执行：

```sh
node scripts/sync-plugin.mjs
node scripts/sync-plugin.mjs --check
```

## 运行示例

启动本地服务：

```sh
cd sse-server
pnpm install
pnpm dev
```

使用 HBuilderX 打开 `uniapp-sse-playground` 或 `uniappx-sse-playground`，选择目标平台运行。测试地址：

- Web / iOS 模拟器：`http://localhost:3000/sse`
- Android 模拟器：`http://10.0.2.2:3000/sse`
- 真机：改成开发电脑的局域网 IP，并确保设备可以访问服务。

其他协议端点为 `/line-stream`、`/jsonl-stream`、`/raw-stream`。

## 验证

本机测试需要 Node.js 22.18+ 与 Swift 工具链：

```sh
node --test tests/*.test.mjs
node scripts/check-uts-compile.mjs
```

这些测试覆盖 UTS/Web 解析、Web 连接行为、iOS UTF-8 解码器和 Harmony UTF-8 解码器；编译检查覆盖传统 uni-app 与 uni-app x 的 Android/iOS UTS 转换。原生桥接仍需按 [tests/README.md](tests/README.md) 在 HBuilderX 中验收。

Harmony `module.har` 的生成说明见 [docs/harmony-module-har-build.md](docs/harmony-module-har-build.md)。
