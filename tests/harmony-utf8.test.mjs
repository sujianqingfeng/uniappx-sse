import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'

const source = await fs.readFile(new URL('../uniapp-sse-playground/uni_modules/hens-sse/utssdk/internal/utf8.uts', import.meta.url), 'utf8')
const code = stripTypeScriptTypes(source)
const { Utf8StreamDecoder } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

function decodeInChunks(bytes, splits) {
  const decoder = new Utf8StreamDecoder()
  let output = ''
  let offset = 0
  for (const size of splits) {
    output += decoder.decode(Uint8Array.from(bytes.slice(offset, offset + size)).buffer)
    offset += size
  }
  output += decoder.decode(Uint8Array.from(bytes.slice(offset)).buffer)
  return output + decoder.flush()
}

test('Harmony incremental UTF-8 decoder preserves split characters', () => {
  const text = '你好🙂stream'
  const bytes = [...Buffer.from(text, 'utf8')]
  for (let first = 0; first <= bytes.length; first++) {
    for (let second = first; second <= bytes.length; second++) {
      assert.equal(decodeInChunks(bytes, [first, second - first]), text, `${first},${second}`)
    }
  }
})

test('Harmony UTF-8 decoder replaces malformed and truncated input', () => {
  assert.equal(decodeInChunks([0xc0, 0xaf], []), '\uFFFD\uFFFD')
  assert.equal(decodeInChunks([0xe4, 0xbd], []), '\uFFFD')
  assert.equal(decodeInChunks([0xed, 0xa0, 0x80], []), '\uFFFD\uFFFD\uFFFD')
})
