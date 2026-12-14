/**
 * Host selection. The bundle admits `linux`, `wsl`, and `win32`; every other
 * platform fails closed with a visible error.
 * @module dsh-wsl-keepalive/hosts
 */

import type { HostService } from '../core/host.ts'
import { UnsupportedHostService } from './unsupported.ts'
import { WindowsHostService } from './windows.ts'
import { isWsl, WslHostService } from './wsl.ts'

/**
 * Select the host adapter.
 *
 * `wsl` is DSH's explicit WSL platform token and maps straight to the WSL
 * service. Node's `process.platform` never reports it, so a real WSL Host
 * still arrives as `linux`: that branch keeps the runtime `isWsl()` test and
 * a plain Linux Host stays deliberately unsupported, so the plugin never
 * pretends a WSL switch exists there. `win32` is the native Windows host.
 * @param platform - Host platform, injectable for tests; an explicit `wsl`
 * skips detection.
 * @param wsl - whether this Linux host is WSL, injectable for tests.
 */
export function createHostService(
  platform: string = process.platform,
  wsl: boolean = isWsl({ platform }),
): HostService {
  if (platform === 'wsl') return new WslHostService()
  if (platform === 'linux') return wsl ? new WslHostService() : new UnsupportedHostService()
  if (platform === 'win32') return new WindowsHostService()
  return new UnsupportedHostService()
}
