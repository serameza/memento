#!/usr/bin/env node
/**
 * Firefox (AMO) package.
 * Usage: MEMENTO_URL=https://notes.example.com node scripts/build-firefox.mjs
 *
 * - same guarantees as the Chrome build (fixed URL, hidden settings, minimal permissions)
 * - background.scripts (Firefox has no service_worker), no sidePanel
 * - sidebar_action, gecko.id and data_collection_permissions (required by AMO; Firefox 140+)
 * - not minified or transpiled, so AMO needs no source upload
 */
import path from 'path'
import {
  extRoot,
  PROD_ORIGIN,
  OPTIONAL_ALL_SITES,
  ICONS,
  log,
  copySources,
  processSidepanelJs,
  processSidepanelHtml,
  generateIcons,
  readSourceManifest,
  writeManifest,
  verifyDist,
  zipDir,
} from './build-lib.mjs'

const distDir = path.join(extRoot, 'dist-firefox')
const outXpi = path.join(extRoot, 'memento-web-clipper-firefox.xpi')

function firefoxManifest(src) {
  const m = { ...src }
  m.permissions = ['activeTab', 'scripting', 'storage']
  m.host_permissions = [`${PROD_ORIGIN}/*`]
  m.optional_host_permissions = [...OPTIONAL_ALL_SITES]
  delete m.content_scripts
  delete m.side_panel
  m.background = { scripts: ['background.js'] }
  m.icons = { ...ICONS }
  m.action = { ...m.action, default_icon: { ...ICONS } }
  m.sidebar_action = { ...m.sidebar_action, default_icon: { ...ICONS } }
  m.browser_specific_settings = {
    gecko: {
      id: src.browser_specific_settings?.gecko?.id || 'memento-clipper@memento-note.com',
      strict_min_version: '140.0',
      // Sent to the user's Memento server, only on a "Clip" click: page content or selection
      // (websiteContent) and page URL and title (browsingActivity).
      data_collection_permissions: { required: ['websiteContent', 'browsingActivity'] },
    },
    // data_collection_permissions needs Firefox for Android 142. Android has no sidebar_action,
    // so untick Android on AMO if it is offered.
    gecko_android: { strict_min_version: '142.0' },
  }
  return m
}

try {
  log('Build Firefox (AMO)', 'blue')
  copySources(distDir)
  processSidepanelJs(distDir)
  processSidepanelHtml(distDir)
  writeManifest(distDir, firefoxManifest(readSourceManifest()))
  await generateIcons(distDir)
  const { files, manifest } = verifyDist(distDir, { target: 'firefox' })
  const size = zipDir(distDir, outXpi)
  log(
    `OK ${outXpi} (${(size / 1024).toFixed(1)} KB, ${files.length} files, v${manifest.version})`,
    'green',
  )
  log(
    'Test: npx web-ext run --source-dir dist-firefox   |   Lint: npx web-ext lint --source-dir dist-firefox',
    'reset',
  )
} catch (e) {
  log(`Build failed: ${e.message}`, 'red')
  process.exit(1)
}
