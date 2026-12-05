# Changelog

## 2.0.3 (2026-12-05)
- 修复部分 SSE 响应首条消息可能丢失的问题。
- 统一 App、Harmony 与 Web 的事件格式、超时行为和 HTTP 错误处理。
- 新增 `maxBufferSize` 配置，避免异常响应造成内存持续增长。
- 新增 `connection.close()`，与 `abort()` 等价。
- 修复 Harmony `PATCH` 请求方法错误及尾部中文、emoji 偶尔丢失的问题。
- 改善 Web 跨域流式请求的兼容性。
- 改善 iOS 网络安全配置：不再默认放开全部 HTTP 明文请求；如需访问 HTTP 测试服务，请在宿主工程中配置对应 ATS 例外。
- 修复 Android、iOS、Harmony 原生编译问题，提升自定义基座与离线打包稳定性。
## 2.0.2 - 2026-09-10

- 新增 `connectStream` 参数中的 `onOpen/onChunk/onMessage/onError/onComplete` 初始回调，避免传统 uni-app 快速响应时丢失初始事件。升级后建议一次传入所需监听；原有 on/off 方法仍可替换或取消监听，已发出的事件不会重放。
- 修复 iOS `onMessage.data` 无法在 JS 回调中读取，以及自动解析的 JSON 数组、对象中 `null` 丢失的问题。
- 修复 iOS 中文、emoji 等 UTF-8 字符跨网络分片时文本丢失的问题；非法编码及正常结束时的残缺字符以 `U+FFFD` 替换。
- SSE 支持 CR、LF、CRLF 和跨分片换行，保留正常结束时派发缓冲中最后一条消息的行为。
- 修复 Android/iOS 调用 `connectStream` 后立即 `abort()` 仍可能启动请求的问题。
- 更新使用示例及兼容说明：传统 uni-app Android 在 HBuilderX 5.24 下仍可能丢失自动解析 JSON 对象中的 `null` 字段，可使用 `autoParseJson: false` 并在 JS 中解析 `rawText`。

## 2.0.1 - 2026-04-30

- 修复 Android 自定义基座与本地调试环境中的网络库依赖冲突问题。

## 2.0.0 - 2026-04-12

- 支持 `sse`、`line`、`jsonl`、`raw` 四种文本流协议
- 新增 `connectStream(options) => StreamConnection`
- 新增 Harmony 平台支持，需允许网络访问
- 移除旧版 SSE API；旧版调用需要迁移到 `connectStream` 及连接对象的事件监听方法

## 1.0.0 - 2025-08-10

首个 SSE 版本。
