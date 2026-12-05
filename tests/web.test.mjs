import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import test from 'node:test'

const source = await fs.readFile(new URL('../uniapp-sse-playground/uni_modules/hens-sse/utssdk/web/index.js', import.meta.url), 'utf8')
const { connectStream } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

async function withServer(handler, run) {
  const server = http.createServer(handler)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  try {
    await run(`http://127.0.0.1:${port}`)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
}

function collect(options) {
  return new Promise((resolve) => {
    const result = { opens: [], chunks: [], messages: [], errors: [], completes: 0 }
    connectStream({
      ...options,
      onOpen: evt => result.opens.push(evt),
      onChunk: evt => result.chunks.push(evt.text),
      onMessage: evt => {
        result.messages.push(evt)
        if (options.throwOnMessage) throw new Error('user callback failure')
      },
      onError: err => result.errors.push(err),
      onComplete: () => {
        result.completes += 1
        resolve(result)
      }
    })
  })
}

test('web connectStream parses BOM and skips SSE blocks without data', async () => {
  await withServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
    res.end('\uFEFFevent: ping\nid: 1\n\ndata: hello\n\n')
  }, async (base) => {
    const result = await collect({ url: `${base}/sse`, protocol: 'sse' })
    assert.equal(result.errors.length, 0)
    assert.equal(result.completes, 1)
    assert.equal(result.messages.length, 1)
    assert.equal(result.messages[0].data, 'hello')
    assert.equal(result.messages[0].event, '')
    assert.equal(result.messages[0].id, '')
  })
})

test('web connectStream sends JSON content type and SSE accept by default', async (t) => {
  let seen = null
  await withServer((req, res) => {
    let body = ''
    req.on('data', chunk => { body += chunk })
    req.on('end', () => {
      seen = {
        contentType: req.headers['content-type'],
        cacheControl: req.headers['cache-control'],
        accept: req.headers.accept,
        body
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
      res.end('data: ok\n\n')
    })
  }, async (base) => {
    const result = await collect({
      url: `${base}/sse`,
      method: 'POST',
      protocol: 'sse',
      body: { prompt: '你好' }
    })
    assert.equal(result.errors.length, 0)
  })
  assert.equal(seen.contentType, 'application/json; charset=utf-8')
  assert.equal(seen.cacheControl, 'max-age=0')
  assert.equal(seen.accept, 'text/event-stream')
  assert.equal(seen.body, '{"prompt":"你好"}')
})

test('web connectStream times out while waiting for response headers', async () => {
  await withServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
  }, async (base) => {
    const result = await collect({ url: `${base}/sse`, timeout: 20 })
    assert.equal(result.errors.length, 1)
    assert.equal(result.errors[0].errCode, 9030003)
    assert.equal(result.errors[0].errMsg, 'Stream connection timeout')
    assert.equal(result.completes, 1)
  })
})

test('web connectStream enforces maxBufferSize', async () => {
  await withServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
    res.end(`data: ${'a'.repeat(64)}`)
  }, async (base) => {
    const result = await collect({ url: `${base}/sse`, protocol: 'sse', maxBufferSize: 16 })
    assert.equal(result.messages.length, 0)
    assert.equal(result.errors.length, 1)
    assert.equal(result.errors[0].errCode, 9030008)
    assert.equal(result.completes, 1)
  })
})

test('web connectStream validates options and isolates user callback exceptions', async () => {
  const invalid = await collect({ url: 'http://127.0.0.1:9/', timeout: 0 })
  assert.equal(invalid.errors[0].errCode, 9030001)

  const invalidMethod = await collect({ url: 'http://127.0.0.1:9/', method: 'QUERY' })
  assert.equal(invalidMethod.errors[0].errCode, 9030001)

  const invalidGetBody = await collect({ url: 'http://127.0.0.1:9/', method: 'GET', body: { prompt: 'x' } })
  assert.equal(invalidGetBody.errors[0].errCode, 9030001)

  await withServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
    res.end('data: one\n\ndata: two\n\n')
  }, async (base) => {
    const result = await collect({ url: `${base}/sse`, throwOnMessage: true })
    assert.equal(result.messages.length, 2)
    assert.equal(result.errors.length, 0)
    assert.equal(result.completes, 1)
  })
})
