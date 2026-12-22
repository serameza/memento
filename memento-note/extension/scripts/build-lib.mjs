/**
 * Shared by the store builds (Chrome Web Store and AMO).
 * The source folder (extension/) keeps a configurable server URL and the diagnostics panel.
 * Store builds are locked to one server, given by MEMENTO_URL, and only write to dist-*.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import AdmZip from 'adm-zip'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const extRoot = path.resolve(__dirname, '..')
const projectRoot = path.resolve(extRoot, '..')
const publicIconsDir = path.join(projectRoot, 'public', 'icons')

export const PROD_ORIGIN = (process.env.MEMENTO_URL || '').replace(/\/+$/, '')
if (!PROD_ORIGIN) {
  console.error('Set MEMENTO_URL to your server, e.g. MEMENTO_URL=https://notes.example.com')
  process.exit(1)
}
/** Requested on demand (user click), never at install time. */
export const OPTIONAL_ALL_SITES = ['http://*/*', 'https://*/*']

/** Allow list: only these files and folders go into the packages. */
const INCLUDE = [
  'manifest.json',
  'background.js',
  'content.js',
  'i18n.js',
  'sidepanel.html',
  'sidepanel.css',
  'sidepanel.js',
  '_locales',
]

const C = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  red: '\x1b[31m',
}
export function log(msg, color = 'reset') {
  console.log(`${C[color]}${msg}${C.reset}`)
}

function copyRecursive(src, dest) {
  const st = fs.statSync(src)
  if (st.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true })
    for (const e of fs.readdirSync(src)) copyRecursive(path.join(src, e), path.join(dest, e))
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(src, dest)
  }
}

export function copySources(distDir) {
  fs.rmSync(distDir, { recursive: true, force: true })
  fs.mkdirSync(distDir, { recursive: true })
  for (const item of INCLUDE) copyRecursive(path.join(extRoot, item), path.join(distDir, item))
}

function replaceOrFail(content, pattern, replacement, label) {
  if (!pattern.test(content))
    throw new Error(`Pattern not found (${label}). Did the source change?`)
  return content.replace(pattern, replacement)
}

/** sidepanel.js: fixed server URL, server settings and diagnostics hidden. */
export function processSidepanelJs(distDir) {
  const p = path.join(distDir, 'sidepanel.js')
  let s = fs.readFileSync(p, 'utf8')
  s = replaceOrFail(
    s,
    /const ALLOW_INSTANCE_CONFIG = true/,
    'const ALLOW_INSTANCE_CONFIG = false',
    'ALLOW_INSTANCE_CONFIG',
  )
  s = replaceOrFail(
    s,
    /const ALLOW_DIAGNOSTICS = true/,
    'const ALLOW_DIAGNOSTICS = false',
    'ALLOW_DIAGNOSTICS',
  )
  s = replaceOrFail(
    s,
    /const DEFAULT_BASE = '[^']*'/,
    `const DEFAULT_BASE = '${PROD_ORIGIN}'`,
    'DEFAULT_BASE',
  )
  fs.writeFileSync(p, s)
}

/** sidepanel.html: no third-party requests (system fonts) and no localhost presets. */
export function processSidepanelHtml(distDir) {
  const p = path.join(distDir, 'sidepanel.html')
  let s = fs.readFileSync(p, 'utf8')
  s = s.replace(/^\s*<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>\s*\n/gm, '')
  s = s.replace(
    /^\s*<button[^>]+data-url="http:\/\/(localhost|127\.0\.0\.1)[^>]*>[^<]*<\/button>\s*\n/gm,
    '',
  )
  s = s.replace(/placeholder="http:\/\/localhost:3000"/, `placeholder="${PROD_ORIGIN}"`)
  fs.writeFileSync(p, s)
}

export async function generateIcons(distDir) {
  const sharp = (await import('sharp')).default
  const src512 = path.join(publicIconsDir, 'icon-512.svg')
  const src192 = path.join(publicIconsDir, 'icon-192.svg')
  for (const size of [16, 48, 128]) {
    await sharp(size >= 128 ? src512 : src192)
      .resize(size, size)
      .png()
      .toFile(path.join(distDir, `icon-${size}.png`))
  }
}

export const ICONS = { 16: 'icon-16.png', 48: 'icon-48.png', 128: 'icon-128.png' }

export function readSourceManifest() {
  return JSON.parse(fs.readFileSync(path.join(extRoot, 'manifest.json'), 'utf8'))
}

export function writeManifest(distDir, manifest) {
  fs.writeFileSync(path.join(distDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
}

function listFiles(dir, base = '') {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = path.posix.join(base, e.name)
    if (e.isDirectory()) out.push(...listFiles(path.join(dir, e.name), rel))
    else out.push(rel)
  }
  return out.sort()
}

/** Blocking checks on the dist folder before zipping. */
export function verifyDist(distDir, { target }) {
  const errors = []
  const manifest = JSON.parse(fs.readFileSync(path.join(distDir, 'manifest.json'), 'utf8'))
  const files = listFiles(distDir)

  const manifestText = JSON.stringify(manifest)
  if (/localhost|127\.0\.0\.1|192\.168\./.test(manifestText))
    errors.push('manifest: contains localhost or a LAN IP')
  if (manifest.host_permissions?.some((h) => h !== `${PROD_ORIGIN}/*`))
    errors.push('host_permissions: something other than MEMENTO_URL')
  if (manifest.content_scripts)
    errors.push('manifest: content_scripts must not be declared in a store build')
  if (manifest.permissions?.includes('tabs')) errors.push('manifest: unexpected "tabs" permission')

  const js = fs.readFileSync(path.join(distDir, 'sidepanel.js'), 'utf8')
  if (!/const ALLOW_INSTANCE_CONFIG = false/.test(js))
    errors.push('sidepanel.js: ALLOW_INSTANCE_CONFIG is not false')
  if (!/const ALLOW_DIAGNOSTICS = false/.test(js))
    errors.push('sidepanel.js: ALLOW_DIAGNOSTICS is not false')

  const html = fs.readFileSync(path.join(distDir, 'sidepanel.html'), 'utf8')
  if (/googleapis|gstatic|localhost|127\.0\.0\.1/.test(html))
    errors.push('sidepanel.html: third-party or localhost reference left')
  for (const f of ['sidepanel.js', 'content.js', 'background.js']) {
    const c = fs.readFileSync(path.join(distDir, f), 'utf8')
    if (/google\.com\/s2\/favicons|googleapis\.com/.test(c))
      errors.push(`${f}: calls a third-party Google service`)
  }

  const forbidden =
    /(^|\/)(diagnose\.js|test-sidepanel\.html|README\.md|PUBLICATION\.md|.*\.(zip|xpi|py|mjs|map))$/i
  for (const f of files) if (forbidden.test(f)) errors.push(`forbidden file in the package: ${f}`)

  const referenced = [
    manifest.background?.service_worker,
    ...(manifest.background?.scripts || []),
    manifest.side_panel?.default_path,
    manifest.sidebar_action?.default_panel,
    ...Object.values(manifest.icons || {}),
  ].filter(Boolean)
  for (const r of referenced) if (!files.includes(r)) errors.push(`referenced file missing: ${r}`)

  if (target === 'firefox') {
    if (!manifest.browser_specific_settings?.gecko?.id) errors.push('firefox: gecko.id missing')
    if (!manifest.browser_specific_settings?.gecko?.data_collection_permissions)
      errors.push('firefox: data_collection_permissions missing')
    if (manifest.permissions?.includes('sidePanel') || manifest.side_panel)
      errors.push('firefox: Chrome-only keys present')
    if (manifest.background?.service_worker)
      errors.push('firefox: background.service_worker is not supported')
  } else {
    if (manifest.browser_specific_settings || manifest.sidebar_action)
      errors.push('chrome: Firefox-only keys present')
  }

  if (errors.length) throw new Error('Package check failed:\n  - ' + errors.join('\n  - '))
  return { manifest, files }
}

export function zipDir(distDir, outPath) {
  fs.rmSync(outPath, { force: true })
  const zip = new AdmZip()
  for (const rel of listFiles(distDir)) {
    const dir = path.posix.dirname(rel)
    zip.addLocalFile(path.join(distDir, rel), dir === '.' ? '' : dir)
  }
  zip.writeZip(outPath)
  return fs.statSync(outPath).size
}
