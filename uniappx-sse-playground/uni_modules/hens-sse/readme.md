# hens-sse

`hens-sse` 是适用于 uni-app 与 uni-app x 的跨端流式 HTTP 请求插件，支持 SSE、JSONL / NDJSON、按行文本流和原始文本流，可用于 AI 大模型流式输出、聊天打字机、实时消息、日志流和进度推送等场景。

支持平台：Web、App Android、App iOS、App Harmony。微信小程序暂不支持。

## 导入

```ts
import { connectStream } from '@/uni_modules/hens-sse'
```

## 快速开始

```ts
const connection = connectStream({
  url: 'https://example.com/stream',
  method: 'GET',
  protocol: 'sse',
  onOpen: (evt) => {
    console.log('connected', evt.statusCode)
  },
  onChunk: (evt) => {
    console.log('chunk', evt.text)
  },
  onMessage: (evt) => {
    console.log('message', evt.data, evt.rawText, evt.event, evt.id)
  },
  onError: (err) => {
    console.error(err.errCode, err.errMsg)
  },
  onComplete: () => {
    console.log('finished')
  }
})
```

建议把回调直接写在 `connectStream` 参数里。返回连接后再调用 `onXxx`，适合运行中替换监听，不适合作为首次监听方式。

## AI 流式对话示例

```ts
let answer = ''

const connection = connectStream({
  url: 'https://api.example.com/chat/stream',
  method: 'POST',
  protocol: 'sse',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json; charset=utf-8'
  },
  body: JSON.stringify({
    messages: [
      { role: 'user', content: '你好' }
    ],
    stream: true
  }),
  onMessage: (evt) => {
    if (evt.rawText == '[DONE]') return
    answer += evt.rawText
  },
  onError: (err) => {
    console.error('stream error', err.errCode, err.errMsg)
  },
  onComplete: () => {
    console.log('answer', answer)
  }
})
```

如果服务端每条 `data` 都是 JSON，可传 `autoParseJson: true`，然后读取 `evt.data`；原始文本始终保留在 `evt.rawText`。

## 停止连接

```ts
connection.close()
```

`close()` 与 `abort()` 等价。页面卸载时建议关闭连接：

```ts
onUnload(() => {
  connection.close()
})
```

## 参数

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `url` | `string` | 必填 | 流式接口地址 |
| `method` | `string` | `GET` | `GET`、`POST`、`PUT`、`PATCH`、`DELETE`、`HEAD`、`OPTIONS` |
| `headers` | `object` | 无 | 请求头 |
| `body` | `object \| string` | 无 | 请求体；JSON 请求建议先 `JSON.stringify`；`GET` 和 `HEAD` 不支持请求体 |
| `timeout` | `number` | `60000` | 等待响应头的最大时间，单位毫秒；不是整条流的总时长 |
| `maxBufferSize` | `number` | `1048576` | 未完成 message 的最大缓冲字符数 |
| `protocol` | `string` | `sse` | `sse`、`line`、`jsonl`、`raw` |
| `autoParseJson` | `boolean` | 按协议决定 | 是否把 message 文本解析为 JSON 对象或数组 |
| `debug` | `boolean` | `false` | 是否输出调试日志；生产环境不建议开启 |
| `onOpen` | `function` | 无 | 收到响应头时触发 |
| `onChunk` | `function` | 无 | 收到解码后的文本片段时触发 |
| `onMessage` | `function` | 无 | 收到完整 message 时触发 |
| `onError` | `function` | 无 | 请求或流读取失败时触发 |
| `onComplete` | `function` | 无 | 连接结束时触发一次 |

## 协议选择

### SSE

适合 `text/event-stream`、AI 流式输出和实时推送：

```ts
connectStream({ url, protocol: 'sse' })
```

### 按行文本

每一行触发一次 `onMessage`：

```ts
connectStream({ url, protocol: 'line' })
```

### JSONL / NDJSON

每一行按 JSON 解析；解析失败时保留原文：

```ts
connectStream({ url, protocol: 'jsonl' })
```

### 原始文本流

只触发 `onChunk`，不触发 `onMessage`：

```ts
connectStream({ url, protocol: 'raw' })
```

## 常用配置

### 关闭自动 JSON 解析

```ts
connectStream({
  url,
  protocol: 'jsonl',
  autoParseJson: false,
  onMessage: (evt) => {
    const value = JSON.parse(evt.rawText)
    console.log(value)
  }
})
```

### 自定义请求头

```ts
connectStream({
  url,
  protocol: 'sse',
  headers: {
    'Authorization': `Bearer ${token}`,
    'X-Request-Id': `${Date.now()}`
  }
})
```

### 调整缓冲上限

```ts
connectStream({
  url,
  protocol: 'sse',
  maxBufferSize: 2 * 1024 * 1024
})
```

## 平台注意事项

- Web 端需要接口允许 CORS。
- Android 模拟器访问电脑本机服务时使用 `http://10.0.2.2:端口`。
- Android、iOS 或 Harmony 访问 HTTP 明文地址时，需要在宿主工程中按平台要求允许对应测试域名；生产环境建议使用 HTTPS。
- 真机调试时，把接口地址改为电脑局域网 IP，并确认设备与电脑在同一网络。
- Harmony 系统流式 HTTP API 可能在响应体之后才能拿到状态码；因此 Harmony 成功响应的 `onOpen.statusCode` 可能为 `0`，HTTP 错误仍会按错误回调返回。
- 传统 uni-app Android 如需完整保留 JSON 中的 `null` 字段，建议设置 `autoParseJson: false`，自行解析 `evt.rawText`。
- `debug: true` 会输出流内容，包含敏感数据时不要在生产环境开启。

## 错误码

| 错误码 | 含义 |
| --- | --- |
| `9030001` | 参数无效 |
| `9030002` | URL 无效 |
| `9030003` | 网络请求失败 |
| `9030004` | HTTP 状态码非 2xx |
| `9030005` | 流解码失败 |
| `9030006` | 流解析失败 |
| `9030007` | 当前环境不支持流读取 |
| `9030008` | 流缓冲超过 `maxBufferSize` |

## 更新

升级到 2.0.3 后，App 需要重新编译；使用自定义调试基座时也需要重新制作基座。
