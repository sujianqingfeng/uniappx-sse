function createStreamError(code, message, data) {
  return {
    errSubject: 'hens-sse-stream-api',
    errCode: code,
    errMsg: message || 'Stream error',
    data: data || null,
  }
}

const LOG_TAG = '[hens-sse]'
const DEFAULT_MAX_BUFFER_SIZE = 1024 * 1024
let webRequestIndex = 0

function nextRequestId() {
  webRequestIndex += 1
  return `sse_${Date.now()}_${webRequestIndex}`
}

function normalizeDebug(debug) {
  return debug === true
}

function logDebug(enabled, requestId, stage, data = null) {
  if (!enabled) return
  const prefix = `${LOG_TAG} [${requestId}] ${stage}`
  if (data != null) {
    console.log(prefix, data)
    return
  }
  console.log(prefix)
}

class WebStreamConnection {
  constructor(options) {
    this.openCallback = options.onOpen || null
    this.chunkCallback = options.onChunk || null
    this.messageCallback = options.onMessage || null
    this.errorCallback = options.onError || null
    this.completeCallback = options.onComplete || null
    this.completed = false
    this.aborter = null
  }

  setAborter(aborter) {
    this.aborter = aborter
  }

  abort() {
    if (this.completed) return
    try { this.aborter && this.aborter() } catch (_) {}
    this.finishOnce()
  }

  close() {
    this.abort()
  }

  onOpen(callback) { this.openCallback = callback || null }
  offOpen() { this.openCallback = null }
  onChunk(callback) { this.chunkCallback = callback || null }
  offChunk() { this.chunkCallback = null }
  onMessage(callback) { this.messageCallback = callback || null }
  offMessage() { this.messageCallback = null }
  onError(callback) { this.errorCallback = callback || null }
  offError() { this.errorCallback = null }
  onComplete(callback) { this.completeCallback = callback || null }
  offComplete() { this.completeCallback = null }

  emitOpen(evt) {
    if (this.completed || !this.openCallback) return
    try { this.openCallback(evt) } catch (_) {}
  }
  emitChunk(text) {
    if (this.completed || !text || !this.chunkCallback) return
    try { this.chunkCallback({ text }) } catch (_) {}
  }
  emitMessage(evt) {
    if (this.completed || !this.messageCallback) return
    try { this.messageCallback(evt) } catch (_) {}
  }
  emitError(err) {
    if (this.completed || !this.errorCallback) return
    try { this.errorCallback(err) } catch (_) {}
  }
  finishOnce() {
    if (this.completed) return
    this.completed = true
    if (!this.completeCallback) return
    try { this.completeCallback() } catch (_) {}
  }
}

function normalizeProtocol(protocol) {
  return protocol || 'sse'
}

function parseDataText(dataText) {
  if (!dataText) return ''
  const text = dataText.trim()
  if (!text) return ''
  const looksLikeJsonObject = text.startsWith('{') && text.endsWith('}')
  const looksLikeJsonArray = text.startsWith('[') && text.endsWith(']')
  if (!looksLikeJsonObject && !looksLikeJsonArray) return dataText
  try {
    const parsed = JSON.parse(text)
    return parsed == null ? dataText : parsed
  } catch (_) {
    return dataText
  }
}

function resolveAutoParseJson(protocol, autoParseJson) {
  if (autoParseJson != null) return autoParseJson === true
  return protocol === 'jsonl'
}

function parseLineBuffer(buffer, final, autoParseJson = false) {
  const messages = []
  let rest = buffer
  while (true) {
    const idx = rest.indexOf('\n')
    if (idx === -1) break
    let line = rest.slice(0, idx)
    if (line.endsWith('\r')) line = line.slice(0, -1)
    rest = rest.slice(idx + 1)
    messages.push({ data: autoParseJson ? parseDataText(line) : line, rawText: line })
  }
  if (final && rest.length > 0) {
    let line = rest
    if (line.endsWith('\r')) line = line.slice(0, -1)
    messages.push({ data: autoParseJson ? parseDataText(line) : line, rawText: line })
    rest = ''
  }
  return { messages, rest }
}

function parseJsonlBuffer(buffer, final, autoParseJson = true) {
  return parseLineBuffer(buffer, final, autoParseJson)
}

function parseSseBlock(block, autoParseJson = false) {
  const lines = block.split('\n')
  let event = null
  let id = null
  const dataLines = []
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]
    if (line.endsWith('\r')) line = line.slice(0, -1)
    if (!line || line.startsWith(':')) continue
    const idx = line.indexOf(':')
    const field = idx === -1 ? line : line.slice(0, idx)
    let value = idx === -1 ? '' : line.slice(idx + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'event') event = value
    else if (field === 'id') id = value
    else if (field === 'data') dataLines.push(value)
  }
  if (dataLines.length === 0) return null
  const rawText = dataLines.join('\n')
  return {
    data: autoParseJson ? parseDataText(rawText) : rawText,
    rawText,
    event: event || '',
    id: id || ''
  }
}

function parseSseBuffer(buffer, final, autoParseJson = false) {
  const messages = []
  // Use string splitting: the iOS UTS regexp implementation misindexes Unicode text.
  const input = buffer.startsWith('\uFEFF') ? buffer.slice(1) : buffer
  const trailingCr = input.endsWith('\r')
  let rest = input.split('\r\n').join('\n').split('\r').join('\n')
  while (true) {
    const index = rest.indexOf('\n\n')
    if (index == -1) break
    const msg = parseSseBlock(rest.slice(0, index), autoParseJson)
    if (msg != null) messages.push(msg)
    rest = rest.slice(index + 2)
  }
  if (final) {
    if (rest.length > 0) {
      const msg = parseSseBlock(rest, autoParseJson)
      if (msg != null) messages.push(msg)
    }
    rest = ''
  } else if (trailingCr) {
    // Preserve CR until the next chunk so a split CRLF is still one line ending.
    rest = rest.endsWith('\n') ? rest.slice(0, -1) + '\r' : rest + '\r'
  }
  return { messages, rest }
}

function parseBuffer(protocol, buffer, final, autoParseJson = null) {
  const shouldAutoParseJson = resolveAutoParseJson(protocol, autoParseJson)
  switch (protocol) {
    case 'line':
      return parseLineBuffer(buffer, final, shouldAutoParseJson)
    case 'jsonl':
      return parseJsonlBuffer(buffer, final, shouldAutoParseJson)
    case 'raw':
      return { messages: [], rest: '' }
    case 'sse':
    default:
      return parseSseBuffer(buffer, final, shouldAutoParseJson)
  }
}

function buildHeaders(custom, protocol, hasBody) {
  const headers = new Headers()
  headers.set('Accept', protocol === 'sse' ? 'text/event-stream' : 'text/plain')
  if (custom && typeof custom === 'object') {
    Object.keys(custom).forEach((key) => {
      const value = custom[key]
      if (value == null) return
      headers.set(key, String(value))
    })
  }
  if (hasBody && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json; charset=utf-8')
  }
  return headers
}

function isAbortError(err) {
  return (
    (typeof DOMException !== 'undefined' && err instanceof DOMException && err.name === 'AbortError') ||
    String((err && err.message) || err).toLowerCase().includes('aborted')
  )
}

export function connectStream(options) {
  const connection = new WebStreamConnection(options || {})
  const protocol = normalizeProtocol(options && options.protocol)
  const autoParseJson = !options || options.autoParseJson == null ? null : options.autoParseJson === true
  const debugEnabled = normalizeDebug(options && options.debug)
  const requestId = nextRequestId()
  const controller = new AbortController()
  let connectTimedOut = false
  let connectTimer = null
  connection.setAborter(() => {
    logDebug(debugEnabled, requestId, 'abort')
    controller.abort()
  })

  setTimeout(async () => {
    try {
      if (connection.completed) return
      if (!options || !options.url || String(options.url).trim().length === 0) {
        const err = createStreamError(9030002, 'Invalid stream URL')
        logDebug(debugEnabled, requestId, 'error', err)
        connection.emitError(err)
        connection.finishOnce()
        return
      }

      if (options.protocol != null && !['sse', 'line', 'jsonl', 'raw'].includes(options.protocol)) {
        const err = createStreamError(9030001, 'Invalid stream protocol')
        logDebug(debugEnabled, requestId, 'error', err)
        connection.emitError(err)
        connection.finishOnce()
        return
      }

      const method = `${options.method || 'GET'}`.trim().toUpperCase() || 'GET'
      if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(method) || ((method === 'GET' || method === 'HEAD') && options.body != null)) {
        const err = createStreamError(9030001, 'Invalid stream method or request body')
        logDebug(debugEnabled, requestId, 'error', err)
        connection.emitError(err)
        connection.finishOnce()
        return
      }

      logDebug(debugEnabled, requestId, 'connect', {
        url: options.url,
        method,
        protocol,
        autoParseJson,
        maxBufferSize: options.maxBufferSize == null ? DEFAULT_MAX_BUFFER_SIZE : Number(options.maxBufferSize),
        hasHeaders: !!options.headers,
        hasBody: options.body != null,
      })

      const timeout = options.timeout == null ? 60000 : Number(options.timeout)
      const maxBufferSize = options.maxBufferSize == null ? DEFAULT_MAX_BUFFER_SIZE : Number(options.maxBufferSize)
      if (!Number.isFinite(timeout) || timeout <= 0 || !Number.isFinite(maxBufferSize) || maxBufferSize <= 0) {
        const err = createStreamError(9030001, 'Invalid stream options')
        logDebug(debugEnabled, requestId, 'error', err)
        connection.emitError(err)
        connection.finishOnce()
        return
      }
      const hasBody = options.body != null
      connectTimer = setTimeout(() => {
        connectTimedOut = true
        controller.abort()
      }, timeout)

      let response
      try {
        response = await fetch(options.url, {
          method,
          headers: buildHeaders(options.headers, protocol, hasBody),
          body: !hasBody ? undefined : (typeof options.body === 'string' ? options.body : JSON.stringify(options.body)),
          signal: controller.signal,
          cache: 'no-cache',
          mode: 'cors'
        })
      } finally {
        if (connectTimer != null) {
          clearTimeout(connectTimer)
          connectTimer = null
        }
      }

      const headerObj = {}
      response.headers.forEach((value, key) => {
        headerObj[key] = value
      })
      logDebug(debugEnabled, requestId, 'open', { statusCode: response.status, headers: headerObj })
      connection.emitOpen({ statusCode: response.status, headers: headerObj })

      if (!response.ok) {
        if (response.body) response.body.cancel().catch(() => {})
        const err = createStreamError(9030004, `HTTP ${response.status}`, { statusCode: response.status })
        logDebug(debugEnabled, requestId, 'error', err)
        connection.emitError(err)
        connection.finishOnce()
        return
      }

      if (!response.body || typeof response.body.getReader !== 'function') {
        const err = createStreamError(9030007, 'ReadableStream is not supported in this environment')
        logDebug(debugEnabled, requestId, 'error', err)
        connection.emitError(err)
        connection.finishOnce()
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
      let buffer = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        const text = decoder.decode(value, { stream: true })
        if (text.length > 0) {
          logDebug(debugEnabled, requestId, 'chunk', { length: text.length, text })
          connection.emitChunk(text)
          if (protocol === 'raw') continue
          buffer += text
          const parsed = parseBuffer(protocol, buffer, false, autoParseJson)
          buffer = parsed.rest
          parsed.messages.forEach((msg) => {
            logDebug(debugEnabled, requestId, 'message', msg)
            connection.emitMessage(msg)
          })
          if (buffer.length > maxBufferSize) {
            const err = createStreamError(9030008, 'Stream buffer limit exceeded', { maxBufferSize })
            logDebug(debugEnabled, requestId, 'error', err)
            connection.emitError(err)
            try { await reader.cancel() } catch (_) {}
            return
          }
        }
      }

      const tail = decoder.decode()
      if (tail.length > 0) {
        logDebug(debugEnabled, requestId, 'chunk', { length: tail.length, text: tail })
        connection.emitChunk(tail)
        if (protocol !== 'raw') buffer += tail
      }
      if (protocol !== 'raw') {
        const parsed = parseBuffer(protocol, buffer, true, autoParseJson)
        parsed.messages.forEach((msg) => {
          logDebug(debugEnabled, requestId, 'message', msg)
          connection.emitMessage(msg)
        })
      }
    } catch (err) {
      if (connectTimedOut) {
        const streamErr = createStreamError(9030003, 'Stream connection timeout')
        logDebug(debugEnabled, requestId, 'error', streamErr)
        connection.emitError(streamErr)
      } else if (!isAbortError(err)) {
        const streamErr = createStreamError(9030003, err instanceof Error ? err.message : String(err))
        logDebug(debugEnabled, requestId, 'error', streamErr)
        connection.emitError(streamErr)
      }
    } finally {
      if (connectTimer != null) clearTimeout(connectTimer)
      logDebug(debugEnabled, requestId, 'complete')
      connection.finishOnce()
    }
  }, 0)

  return connection
}

export { createStreamError }
