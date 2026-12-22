#!/usr/bin/env node
/**
 * Chrome Web Store package.
 * Usage: MEMENTO_URL=https://notes.example.com node scripts/build-chrome-store.mjs
 *
 * - MEMENTO_URL is the default server; each user can enter another one (access to it is asked then);
 *   diagnostics hidden
 * - minimal permissions: activeTab, scripting, storage, sidePanel; host_permissions is that
 *   server only, "all sites" is optional (asked by a click in the panel); no static
 *   content_scripts, no "tabs"
 * - allow list: no dev, test or doc file in the zip
 */
import path from 'path'
import {
  extRoot,
  PROD_ORIGIN,
  OPTIONAL_ALL_SITES,
  log,
  copySources,
  processSidepanelJs,
  processSidepanelHtml,
  readSourceManifest,
  writeManifest,
  verifyDist,
  zipDir,
} from './build-lib.mjs'

const distDir = path.join(extRoot, 'dist-chrome-store')
const outZip = path.join(extRoot, 'memento-web-clipper-chrome-store.zip')

function chromeManifest(src) {
  const m = { ...src }
  m.permissions = ['activeTab', 'scripting', 'storage', 'sidePanel']
  m.host_permissions = [`${PROD_ORIGIN}/*`]
  m.optional_host_permissions = [...OPTIONAL_ALL_SITES]
  delete m.content_scripts
  delete m.sidebar_action
  delete m.browser_specific_settings
  m.minimum_chrome_version = '116'
  return m
}

try {
  log('Build Chrome Web Store', 'blue')
  copySources(distDir)
  processSidepanelJs(distDir, { lockServer: false })
  processSidepanelHtml(distDir)
  writeManifest(distDir, chromeManifest(readSourceManifest()))
  const { files, manifest } = verifyDist(distDir, { target: 'chrome' })
  const size = zipDir(distDir, outZip)
  log(
    `OK ${outZip} (${(size / 1024).toFixed(1)} KB, ${files.length} files, v${manifest.version})`,
    'green',
  )
  log('Test: chrome://extensions > Developer mode > Load unpacked > dist-chrome-store', 'reset')
} catch (e) {
  log(`Build failed: ${e.message}`, 'red')
  process.exit(1)
}
