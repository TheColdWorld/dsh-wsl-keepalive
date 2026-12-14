/**
 * Build for the dsh-wsl-keepalive bundle.
 *
 * The Host half is a normal ESM Node module. The Client half is the lazy-CJS
 * factory the DSH module loader expects: a script that registers the package id
 * and a factory(require) closure. CSS Modules are delivered through the
 * registration's `meta().stylesheets` (the 0.3.0 client-module contract), so
 * the renderer installs and removes the stylesheet with the module record; the
 * factory never touches the DOM.
 */
import { readFile } from 'node:fs/promises'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Rolldown, type UserConfig } from 'tsdown'
import { transform } from 'lightningcss'

const ID = 'dsh-wsl-keepalive'
const CSS_PREFIX = '\0dsh-wsl-keepalive-css:'
const CSS_SUFFIX = '.mjs'

/** Package root; stylesheet metadata keys are paths relative to it. */
const ROOT = dirname(fileURLToPath(import.meta.url))
/** Footer slot where renderChunk writes the registration's style metadata. */
const STYLE_MARKER = '/*__dsh-wsl-keepalive-chunk-styles__*/'

const CLIENT_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  'zod',
  '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots/client',
  '@deepseek-ai/dsh-client-ui-primitives/client',
  '@deepseek-ai/dsh-client-ui-dockkit',
]

/** One compiled stylesheet, keyed by its virtual module id until renderChunk. */
interface ClientStyle {
  /** Path within the package, the meta.stylesheets key and the install data-path. */
  readonly path: string
  /** Compiled CSS text as a JavaScript string expression. */
  readonly text: string
}

const clientStyles = new Map<string, ClientStyle>()

const cssModules = {
  name: 'dsh-wsl-keepalive-css',

  buildStart() {
    clientStyles.clear()
  },

  resolveId(source: string, importer: string | undefined) {
    if (!source.endsWith('.module.css')) return null
    return CSS_PREFIX + (importer === undefined ? source : resolve(dirname(importer), source)) + CSS_SUFFIX
  },

  async load(id: string) {
    if (!id.startsWith(CSS_PREFIX)) return null
    const file = id.slice(CSS_PREFIX.length, -CSS_SUFFIX.length)
    this.addWatchFile(file)
    const result = transform({
      filename: file,
      code: await readFile(file),
      cssModules: { pattern: '[hash]_[local]' },
      minify: true,
    })
    const classes: Record<string, string> = {}
    for (const [local, exported] of Object.entries(result.exports ?? {}).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
      classes[local] = exported.name
    }
    const local = relative(ROOT, file)
    if (local === '' || local === '..' || local.startsWith('..' + sep) || isAbsolute(local)) {
      throw new Error('wsl-keepalive: stylesheet ' + file + ' is outside the package root')
    }
    clientStyles.set(id, {
      path: local.split(sep).join('/'),
      text: JSON.stringify(result.code.toString()),
    })
    return {
      code: 'export default ' + JSON.stringify(classes) + ';',
      moduleSideEffects: 'no-treeshake',
    }
  },

  renderChunk(code: string, chunk: { fileName: string, modules: Record<string, unknown> }) {
    const at = code.indexOf(STYLE_MARKER)
    if (at < 0 || code.indexOf(STYLE_MARKER, at + STYLE_MARKER.length) !== -1) {
      throw new Error('wsl-keepalive: missing or repeated style metadata marker in ' + chunk.fileName)
    }
    const used = new Map<string, ClientStyle>()
    for (const moduleId of Object.keys(chunk.modules)) {
      const style = clientStyles.get(moduleId)
      if (style !== undefined) used.set(style.path, style)
    }
    // A single-entry client bundle that compiled CSS but attached none would
    // ship unstyled; fail the build instead of leaving that to manual review.
    if (used.size === 0 && chunk.fileName === 'client.js' && clientStyles.size > 0) {
      throw new Error('wsl-keepalive: client bundle lost its stylesheet metadata')
    }
    const resources = [...used.values()]
      .map((style) => JSON.stringify(style.path) + ': { text: () => ' + style.text + ' }')
      .join(',')
    const meta = used.size === 0 ? '' : ', meta: () => ({ stylesheets: {' + resources + '} })'
    const output = new Rolldown.RolldownMagicString(code)
    output.overwrite(at, at + STYLE_MARKER.length, meta)
    return output
  },
}

const node: UserConfig = {
  name: ID,
  entry: ['src/index.ts'],
  outDir: 'lib',
  format: ['esm'],
  platform: 'node',
  target: 'es2024',
  fixedExtension: false,
  dts: false,
  clean: false,
  deps: { neverBundle: ['@deepseek-ai/cordis', '@deepseek-ai/schemastery'] },
}

const client: UserConfig = {
  name: ID + '/client',
  entry: { client: 'src/client/index.ts' },
  outDir: 'lib',
  format: 'cjs',
  platform: 'browser',
  target: 'es2024',
  dts: false,
  sourcemap: true,
  clean: false,
  deps: { neverBundle: CLIENT_EXTERNALS },
  plugins: [cssModules as never],
  outputOptions: {
    entryFileNames: 'client.js',
    banner: 'window.__ModuleLoader__.load({ id: ' + JSON.stringify(ID) + ', factory: (require) => {',
    footer: 'return module.exports; } ' + STYLE_MARKER + ' });',
    intro: 'var module = { exports: {} }; var exports = module.exports;',
  },
}

export default [node, client]
