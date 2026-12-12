#!/usr/bin/env node
// Bumps the app version everywhere it lives. Usage: npm run bump [patch|minor|major]
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const part = process.argv[2] ?? 'patch'
if (!['patch', 'minor', 'major'].includes(part)) {
  console.error(`Unknown part "${part}"; use patch, minor or major.`)
  process.exit(1)
}

const read = (f) => readFileSync(root + f, 'utf8')
const write = (f, s) => writeFileSync(root + f, s)

const pkg = JSON.parse(read('package.json'))
const [major, minor, patch] = pkg.version.split('.').map(Number)
const next = part === 'major' ? `${major + 1}.0.0` : part === 'minor' ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`

const swap = (file, from, to) => {
  const text = read(file)
  if (!text.includes(from)) throw new Error(`${file}: version ${pkg.version} not found`)
  write(file, text.replace(from, to))
}

swap('package.json', `"version": "${pkg.version}"`, `"version": "${next}"`)
const lock = JSON.parse(read('package-lock.json'))
lock.version = next
if (lock.packages?.['']) lock.packages[''].version = next
write('package-lock.json', JSON.stringify(lock, null, 2) + '\n')
swap('src-tauri/tauri.conf.json', `"version": "${pkg.version}"`, `"version": "${next}"`)
swap('src-tauri/Cargo.toml', `version = "${pkg.version}"`, `version = "${next}"`)
// Cargo.lock: the entry right after `name = "onegrana"`
const cargoLock = read('src-tauri/Cargo.lock')
write('src-tauri/Cargo.lock', cargoLock.replace(/(name = "onegrana"\r?\nversion = ")[^"]+"/, `$1${next}"`))

console.log(`${pkg.version} → ${next}`)
