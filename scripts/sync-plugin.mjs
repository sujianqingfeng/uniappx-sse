import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = path.join(root, 'uniapp-sse-playground/uni_modules/hens-sse')
const targets = [
  path.join(root, 'uniappx-sse-playground/uni_modules/hens-sse'),
  path.join(root, 'sse-uniapp-v3-demo/uni_modules/hens-sse')
]
const excludedNames = new Set(['.DS_Store'])
const checkOnly = process.argv.includes('--check')

async function listFiles(directory, base = directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (excludedNames.has(entry.name)) continue
    const absolute = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...await listFiles(absolute, base))
    } else if (entry.isFile()) {
      files.push(path.relative(base, absolute))
    }
  }
  return files.sort()
}

async function hashFile(file) {
  return crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex')
}

async function snapshot(directory) {
  const result = new Map()
  try {
    for (const relative of await listFiles(directory)) {
      result.set(relative, await hashFile(path.join(directory, relative)))
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  return result
}

async function copyDirectory(from, to) {
  await fs.mkdir(to, { recursive: true })
  for (const relative of await listFiles(from)) {
    const target = path.join(to, relative)
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.copyFile(path.join(from, relative), target)
  }
}

async function diffTarget(target) {
  const expected = await snapshot(source)
  const actual = await snapshot(target)
  const problems = []
  for (const [file, hash] of expected) {
    if (!actual.has(file)) problems.push(`missing ${file}`)
    else if (actual.get(file) !== hash) problems.push(`different ${file}`)
  }
  for (const file of actual.keys()) {
    if (!expected.has(file)) problems.push(`extra ${file}`)
  }
  return problems
}

if (checkOnly) {
  let failed = false
  for (const target of targets) {
    const problems = await diffTarget(target)
    if (problems.length > 0) {
      failed = true
      console.error(`${path.relative(root, target)} is out of sync:`)
      for (const problem of problems.slice(0, 30)) console.error(`  ${problem}`)
      if (problems.length > 30) console.error(`  ... ${problems.length - 30} more`)
    } else {
      console.log(`${path.relative(root, target)} is in sync`)
    }
  }
  process.exit(failed ? 1 : 0)
}

for (const target of targets) {
  await fs.rm(target, { recursive: true, force: true })
  await copyDirectory(source, target)
  console.log(`synced ${path.relative(root, target)}`)
}
