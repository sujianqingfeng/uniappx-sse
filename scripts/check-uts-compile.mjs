#!/usr/bin/env node
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const inputDir = path.join(root, 'uniapp-sse-playground')
const compilerDir = process.env.UNI_UTS_V1_DIR || '/Applications/HBuilderX.app/Contents/HBuilderX/plugins/uniapp-uts-v1/node_modules/@dcloudio/uni-uts-v1'

if (!fs.existsSync(compilerDir)) {
  console.error(`UTS compiler not found: ${compilerDir}`)
  console.error('Install HBuilderX or set UNI_UTS_V1_DIR to the @dcloudio/uni-uts-v1 package directory.')
  process.exit(2)
}

const uts = require(compilerDir)
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hens-sse-uts-check-'))

async function check(target, isX) {
  const outputDir = path.join(tempRoot, `${target}-${isX ? 'x' : 'classic'}`)
  fs.mkdirSync(outputDir, { recursive: true })
  process.env.UNI_INPUT_DIR = inputDir
  process.env.UNI_OUTPUT_DIR = outputDir
  process.env.NODE_ENV = 'development'
  process.env.HX_Version = process.env.HX_Version || '5.34'

  const filename = path.join(inputDir, `uni_modules/hens-sse/utssdk/${target}/index.uts`)
  const options = {
    inputDir,
    outputDir,
    sourceMap: false,
    components: {},
    customElements: {},
    isX,
    isSingleThread: true,
    isPlugin: true,
    uniModules: [],
    noEmit: true,
  }
  const compile = target === 'app-android' ? uts.toKotlin : uts.toSwift
  const result = await compile(filename, options)
  if (result?.error) {
    const message = typeof result.error === 'string' ? result.error : JSON.stringify(result.error, null, 2)
    throw new Error(`${target} isX=${isX}: ${message}`)
  }
  console.log(`ok ${target} isX=${isX}`)
}

try {
  for (const isX of [false, true]) {
    await check('app-android', isX)
    await check('app-ios', isX)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true })
}
