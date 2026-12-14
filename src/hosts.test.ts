import test from 'node:test'
import assert from 'node:assert/strict'
import { createHostService } from './hosts/index.ts'

test('an explicit wsl platform selects the WSL host without detection', () => {
  assert.equal(createHostService('wsl').kind, 'wsl')
})

test('linux still separates WSL from plain Linux at runtime', () => {
  assert.equal(createHostService('linux', true).kind, 'wsl')
  assert.equal(createHostService('linux', false).kind, 'unsupported')
})

test('win32 selects the Windows host and other platforms fail closed', () => {
  assert.equal(createHostService('win32').kind, 'win32')
  assert.equal(createHostService('darwin', false).kind, 'unsupported')
})
