import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/**
 * Node platform names DSH accepts in `dsh.bundle.platforms` (mirrors
 * `NODE_PLATFORMS` in @deepseek-ai/dsh-app-boot). DSH 0.3.0 also accepts the
 * virtual `wsl` token, which it resolves with its own WSL detection. A value
 * outside this set makes DSH reject the declaration and skip the whole bundle.
 */
const ACCEPTED_PLATFORMS = new Set([
  'aix',
  'android',
  'darwin',
  'freebsd',
  'haiku',
  'linux',
  'openbsd',
  'sunos',
  'win32',
  'cygwin',
  'netbsd',
  'wsl',
])

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  dsh?: { bundle?: { platforms?: unknown } }
}

const platforms: unknown = manifest.dsh?.bundle?.platforms

test('dsh.bundle.platforms is a nonempty list of accepted platform names', () => {
  assert.ok(Array.isArray(platforms), 'dsh.bundle.platforms must be an array')
  assert.ok(platforms.length > 0, 'dsh.bundle.platforms must not be empty')
  for (const value of platforms) {
    assert.equal(typeof value, 'string', 'every platform entry must be a string')
    assert.ok(
      ACCEPTED_PLATFORMS.has(value as string),
      `"${String(value)}" is not an accepted platform name; DSH would reject it and skip the bundle.`,
    )
  }
})

test('the bundle is composed on Linux (including WSL), explicit WSL, and Windows', () => {
  assert.deepEqual([...(platforms as string[])].sort(), ['linux', 'win32', 'wsl'])
  // `linux` stays in the list so a plain Linux host still loads the bundle and
  // selects the fail-closed unsupported host at runtime; `wsl` documents the
  // explicit WSL platform token without changing that admission.
  assert.ok((platforms as string[]).includes('linux'))
  assert.ok((platforms as string[]).includes('wsl'))
})
