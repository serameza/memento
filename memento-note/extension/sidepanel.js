/** Store builds set this to false to lock the extension to one server. */
const ALLOW_INSTANCE_CONFIG = true
/** Store builds set this to false to hide the diagnostics panel. */
const ALLOW_DIAGNOSTICS = true
const DEFAULT_BASE = 'http://localhost:3000'
const STORAGE_KEYS = {
  baseUrl: 'memento_clipper_base_url',
  notebookId: 'memento_clipper_notebook_id',
}
const SESSION_KEY = 'memento_clipper_session'

let state = 'idle'
let notebooks = []
let selectedNotebookId = ''
let pageUrl = ''
let pageTitle = ''
let pageDomain = ''
let pageFavicon = ''
let pageHtml = ''
let pageDir = 'ltr'
let pageLang = ''
let selectionText = ''
let pageRestricted = false
/** The tab URL is unreadable: neither activeTab nor access to all sites was granted. */
let pageNoAccess = false
let lastNoteId = ''
let lastNoteUrl = ''
let successTitle = ''
let successTags = []
let errorMessage = ''
let activeTabId = null
let pendingClipType = 'page'
let analyzeResult = null
let editableTitle = ''
let connected = false
let contentScriptReady = false
const diagLogs = []
let diagOpen = false

const els = {
  screen: document.getElementById('screen'),
  baseUrl: document.getElementById('baseUrl'),
  settingsPanel: document.getElementById('settingsPanel'),
  settingsBtn: document.getElementById('settingsBtn'),
  connBadge: document.getElementById('connBadge'),
  connLabel: document.getElementById('connLabel'),
  settingsStatus: document.getElementById('settingsStatus'),
  applyInstanceBtn: document.getElementById('applyInstanceBtn'),
  openLoginBtn: document.getElementById('openLoginBtn'),
  diagPanel: document.getElementById('diagPanel'),
  diagToggle: document.getElementById('diagToggle'),
  diagBody: document.getElementById('diagBody'),
  copyDiagBtn: document.getElementById('copyDiagBtn'),
}

const ICON_SELECT =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>'
const ICON_CLIP =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>'
const ICON_LINK =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>'

function apiBase() {
  if (!ALLOW_INSTANCE_CONFIG) return DEFAULT_BASE
  return (els.baseUrl?.value || DEFAULT_BASE).replace(/\/$/, '')
}

/** Optional access to all http(s) sites (optional_host_permissions in store builds). */
const ALL_SITES_ORIGINS = ['http://*/*', 'https://*/*']

/** Must be called from a user click (required by permissions.request). */
async function requestAllSitesAccess() {
  try {
    const granted = await chrome.permissions.request({ origins: ALL_SITES_ORIGINS })
    logDiag('all-sites permission', String(granted))
    return granted
  } catch (err) {
    logDiag('all-sites permission failed', String(err?.message || err))
    return false
  }
}

function isRestrictedUrl(url) {
  return !url || /^(chrome|chrome-extension|edge|about|moz-extension|devtools):/i.test(url)
}

async function ensureApiPermission() {
  const origin = `${apiBase()}/*`
  const has = await chrome.permissions.contains({ origins: [origin] })
  if (!has) {
    const granted = await chrome.permissions.request({ origins: [origin] })
    if (!granted) throw new Error(t('errPermissionDenied'))
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapePlainText(s) {
  return escapeHtml(s).replace(/\n/g, '<br/>')
}

/**
 * Small safe Markdown renderer for the side panel: the text is HTML-escaped first (anti-XSS),
 * then regex transforms handle headings, bold, italic, links, inline code and bullet lists.
 * No tables and no raw HTML, on purpose.
 */
function renderMarkdownSafe(md) {
  if (!md) return ''
  let s = escapeHtml(md)
  // Links: http(s) only
  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
  )
  // Longest heading prefix first
  s = s.replace(/^### (.+)$/gm, '<h5 class="md-h5">$1</h5>')
  s = s.replace(/^## (.+)$/gm, '<h4 class="md-h4">$1</h4>')
  s = s.replace(/^# (.+)$/gm, '<h3 class="md-h3">$1</h3>')
  // Bold before italic
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  s = s.replace(/(^|\b)_([^_\n]+)_/g, '$1<em>$2</em>')
  s = s.replace(/`([^`\n]+)`/g, '<code class="md-code">$1</code>')
  s = s.replace(/^(\s*)[-*]\s+(.+)$/gm, '$1<li>$2</li>')
  s = s.replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul class="md-ul">${m}</ul>`)
  // A blank line starts a new paragraph
  s = s.replace(/\n{2,}/g, '</p><p>')
  s = s.replace(/\n/g, '<br/>')
  if (!s.startsWith('<')) s = `<p>${s}</p>`
  else if (!/^<(p|h[3-5]|ul|li)/.test(s)) s = `<p>${s}</p>`
  return s
}

const RTL_CHAR =
  /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/
const LTR_CHAR = /[A-Za-z0-9]/

function detectTextDirection(text) {
  const sample = String(text || '')
    .replace(/\s+/g, '')
    .slice(0, 3000)
  if (!sample) return 'ltr'
  let rtl = 0
  let ltr = 0
  for (const ch of sample) {
    if (RTL_CHAR.test(ch)) rtl++
    else if (LTR_CHAR.test(ch)) ltr++
  }
  if (rtl === 0) return 'ltr'
  return rtl >= ltr ? 'rtl' : 'ltr'
}

function resolveUiDirection(text) {
  if (pageDir === 'rtl') return 'rtl'
  if (pageLang === 'fa' || pageLang === 'ar' || pageLang === 'he') return 'rtl'
  if (/\/persian\b|\/fa\b|bbc\.com\/persian/i.test(pageUrl)) return 'rtl'
  return detectTextDirection(text)
}

function rtlAttrs(text) {
  if (resolveUiDirection(text) !== 'rtl') return ''
  const lang = pageLang && ['fa', 'ar', 'he'].includes(pageLang) ? ` lang="${pageLang}"` : ''
  return ` class="text-rtl" dir="rtl"${lang}`
}

// ---------------------------------------------------------------------------
// Diagnostic logging
// ---------------------------------------------------------------------------

function logDiag(label, detail = '') {
  if (!ALLOW_DIAGNOSTICS) {
    // Store builds log to the console only.
    console.debug('[memento-diag]', label, detail)
    return
  }
  const line = `[${new Date().toLocaleTimeString()}] ${label}${detail ? ` — ${detail}` : ''}`
  diagLogs.push(line)
  if (diagLogs.length > 80) diagLogs.shift()
  renderDiag()
  console.debug('[memento-diag]', label, detail)
}

function renderDiag() {
  if (!ALLOW_DIAGNOSTICS || !els.diagBody) return
  els.diagBody.innerHTML = diagLogs
    .map((l) => `<div class="diag-line">${escapeHtml(l)}</div>`)
    .join('')
  els.diagBody.scrollTop = els.diagBody.scrollHeight
}

function hideDiagnosticsIfNeeded() {
  if (ALLOW_DIAGNOSTICS) return
  els.diagToggle?.setAttribute('hidden', '')
  els.diagPanel?.setAttribute('hidden', '')
}

async function copyDiagnostics() {
  try {
    const text = diagLogs.join('\n')
    await navigator.clipboard.writeText(text)
    logDiag('diagnostics copied')
  } catch (e) {
    logDiag('copy failed', String(e))
  }
}

// ---------------------------------------------------------------------------
// Notebooks
// ---------------------------------------------------------------------------

function sortNotebooksHierarchy(list) {
  const byParent = new Map()
  for (const n of list) {
    const pid = n.parentId || '__root__'
    if (!byParent.has(pid)) byParent.set(pid, [])
    byParent.get(pid).push(n)
  }
  for (const items of byParent.values()) {
    items.sort((a, b) => (a.name || '').localeCompare(b.name || '', uiLocaleTag()))
  }
  const out = []
  const seen = new Set()
  function walk(parentKey, depth) {
    for (const n of byParent.get(parentKey) || []) {
      if (seen.has(n.id)) continue
      seen.add(n.id)
      out.push({ ...n, depth })
      walk(n.id, depth + 1)
    }
  }
  walk('__root__', 0)
  for (const n of list) {
    if (!seen.has(n.id)) out.push({ ...n, depth: 0 })
  }
  return out
}

function notebookSelectHtml() {
  const sorted = sortNotebooksHierarchy(notebooks)
  const opts = sorted
    .map((n) => {
      const indent = n.depth > 0 ? '\u00A0\u00A0'.repeat(n.depth) + '↳ ' : ''
      const sel = n.id === selectedNotebookId ? ' selected' : ''
      return `<option value="${escapeHtml(n.id)}"${sel}>${escapeHtml(indent + (n.name || t('notebookUnnamed')))}</option>`
    })
    .join('')
  return `<select id="notebookSelect" class="notebook-select" aria-label="${escapeHtml(t('destinationNotebook'))}">
    ${notebooks.length ? opts : `<option value="">${escapeHtml(t('noNotebooks'))}</option>`}
  </select>`
}

function formatReadingTime(minutes) {
  const m = Number(minutes) || 0
  if (m <= 0) return ''
  if (m === 1) return t('readingTimeOne')
  return t('readingTimeOther', String(m))
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab
}

// ---------------------------------------------------------------------------
// Content script synchronization
// ---------------------------------------------------------------------------

function storageArea() {
  return chrome.storage.session || chrome.storage.local
}

async function ensureContentScript(tabId) {
  logDiag('ensureContentScript start', `tab=${tabId}`)
  try {
    const resp = await chrome.tabs.sendMessage(tabId, { type: 'PING' })
    if (resp?.ok) {
      contentScriptReady = true
      logDiag('PING ok', `pickMode=${resp.pickMode} sel=${resp.selection?.text?.length || 0}`)
      if (resp.selection) applySelectionFromMessage(resp.selection, { fromPing: true })
      return true
    }
  } catch (err) {
    logDiag('PING failed', String(err?.message || err))
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] })
    logDiag('content script injected')
    // let the script register its listener
    await new Promise((r) => setTimeout(r, 120))
    const resp = await chrome.tabs.sendMessage(tabId, { type: 'PING' })
    contentScriptReady = resp?.ok || false
    logDiag('PING after inject', `ok=${contentScriptReady}`)
    return contentScriptReady
  } catch (err) {
    contentScriptReady = false
    logDiag('content script inject failed', String(err?.message || err))
    return false
  }
}

async function setPickModeOnTab(enabled) {
  if (!activeTabId || pageRestricted || pageNoAccess) {
    logDiag(
      'setPickMode skipped',
      `tab=${activeTabId} restricted=${pageRestricted} noAccess=${pageNoAccess}`,
    )
    return false
  }
  const ok = await ensureContentScript(activeTabId)
  if (!ok) return false
  try {
    const resp = await chrome.tabs.sendMessage(activeTabId, { type: 'SET_PICK_MODE', enabled })
    contentScriptReady = resp?.ok || false
    logDiag('SET_PICK_MODE ok', `enabled=${enabled} pickMode=${resp?.pickMode}`)
    if (resp?.selection) applySelectionFromMessage(resp.selection, { fromSetPickMode: true })
    return contentScriptReady
  } catch (err) {
    contentScriptReady = false
    logDiag('SET_PICK_MODE failed', String(err?.message || err))
    return false
  }
}

async function syncPickMode() {
  await setPickModeOnTab(state === 'idle' && !pageRestricted && !pageNoAccess)
}

async function readSelectionFromStorage() {
  try {
    const data = await storageArea().get(SESSION_KEY)
    const session = data?.[SESSION_KEY]
    if (!session) return null
    logDiag('storage read', `url=${session.url?.slice(0, 60)} sel=${session.text?.length || 0}`)
    return session
  } catch (err) {
    logDiag('storage read failed', String(err?.message || err))
    return null
  }
}

function applySelectionFromMessage(
  msg,
  { fromStorage = false, fromPing = false, fromSetPickMode = false } = {},
) {
  if (!msg) return
  const normalizeUrl = (u) => {
    if (!u) return ''
    try {
      return new URL(u).origin + new URL(u).pathname.replace(/\/+$/, '')
    } catch {
      return u
    }
  }
  const msgUrl = msg.url || ''
  const curUrl = pageUrl || ''

  if (!curUrl) {
    if (msgUrl) {
      pageUrl = msgUrl
      pageTitle = msg.title || pageTitle || ''
      try {
        const u = new URL(msgUrl)
        pageDomain = u.hostname
      } catch {
        // not a parsable URL: leave the domain empty
      }
    } else {
      return
    }
  } else if (normalizeUrl(msgUrl) !== normalizeUrl(curUrl)) {
    return
  }

  selectionText = msg.text || ''
  if (msg.dir?.toLowerCase() === 'rtl') pageDir = 'rtl'
  if (msg.lang) pageLang = msg.lang
  logDiag(
    'selection applied',
    `len=${selectionText.length} source=${fromStorage ? 'storage' : fromPing ? 'ping' : fromSetPickMode ? 'setPickMode' : 'message'}`,
  )
  if (state === 'idle') {
    if (!curUrl) render()
    else updateSelectionUI()
  }
}

/**
 * Re-reads the active tab. `withHtml` also reads the full page HTML, only when the user
 * clicks "Clip this page", never while browsing.
 */
async function refreshPageContext({ withHtml = false } = {}) {
  logDiag('refreshPageContext start')
  const tab = await getActiveTab()
  activeTabId = tab?.id ?? null
  // Without tab access, Chrome and Firefox hide url and title.
  pageNoAccess = Boolean(tab?.id) && !tab?.url
  pageRestricted = tab?.url ? isRestrictedUrl(tab.url) : false
  if (withHtml) pageHtml = ''
  logDiag(
    'active tab',
    `id=${activeTabId} url=${tab?.url?.slice(0, 80)} restricted=${pageRestricted} noAccess=${pageNoAccess}`,
  )

  if (!tab?.id || pageRestricted || pageNoAccess) {
    pageUrl = tab?.url || ''
    pageTitle = tab?.title || (pageNoAccess ? '' : t('pageNotAccessible'))
    pageDomain = ''
    pageFavicon = ''
    selectionText = ''
    contentScriptReady = false
    return
  }

  pageUrl = tab.url
  pageTitle = tab.title || ''
  // Favicon from the browser: no request to a third-party service.
  pageFavicon = /^https?:/i.test(tab.favIconUrl || '') ? tab.favIconUrl : ''
  try {
    pageDomain = new URL(pageUrl).hostname
  } catch {
    pageDomain = pageUrl
  }

  const ok = await ensureContentScript(tab.id)
  if (!ok) {
    // Last resort: the selection saved in storage.
    const session = await readSelectionFromStorage()
    if (session) applySelectionFromMessage(session, { fromStorage: true })
    return
  }

  try {
    const ctx = await chrome.tabs.sendMessage(tab.id, { type: 'GET_CONTEXT', withHtml })
    if (withHtml) pageHtml = ctx?.html || ''
    selectionText = ctx?.text || ''
    pageDir = ctx?.dir?.toLowerCase() === 'rtl' ? 'rtl' : 'ltr'
    pageLang = ctx?.lang || ''
    logDiag('GET_CONTEXT ok', `html=${pageHtml.length} sel=${selectionText.length}`)
  } catch (err) {
    logDiag('GET_CONTEXT failed', String(err?.message || err))
    // Fallback storage
    const session = await readSelectionFromStorage()
    if (session) applySelectionFromMessage(session, { fromStorage: true })
  }
}

async function loadSettings() {
  const stored = await chrome.storage.sync.get([STORAGE_KEYS.baseUrl, STORAGE_KEYS.notebookId])
  if (els.baseUrl) {
    els.baseUrl.value = ALLOW_INSTANCE_CONFIG
      ? stored[STORAGE_KEYS.baseUrl] || DEFAULT_BASE
      : DEFAULT_BASE
  }
  await loadNotebooks(stored[STORAGE_KEYS.notebookId])
}

async function loadNotebooks(preferredId) {
  try {
    await ensureApiPermission()
    const res = await fetch(`${apiBase()}/api/clip/notebooks`, { credentials: 'include' })
    if (!res.ok) {
      connected = false
      updateConnBadge()
      if (res.status === 401) {
        throw new Error(t('errLoginRequired'))
      }
      throw new Error(t('errLoadNotebooks'))
    }
    const data = await res.json()
    notebooks = data.notebooks || []
    selectedNotebookId =
      (preferredId && notebooks.some((n) => n.id === preferredId) ? preferredId : '') ||
      notebooks[0]?.id ||
      ''
    connected = true
    updateConnBadge()
    errorMessage = ''
    setSettingsStatus(t('notebooksLoaded'), false)
    logDiag('notebooks loaded', `${notebooks.length}`)
  } catch (e) {
    notebooks = []
    connected = false
    updateConnBadge()
    errorMessage = e.message
    setSettingsStatus(e.message, true)
    logDiag('notebooks failed', e.message)
  }
}

/** Typed address: trims it and adds a missing scheme (http for a local server). */
function normalizeBaseUrl(value) {
  const v = (value || '').trim().replace(/\/+$/, '')
  if (!v) return DEFAULT_BASE
  if (/^https?:\/\//i.test(v)) return v
  const local =
    /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^[^/:]+\.local\b/i.test(v)
  return `${local ? 'http' : 'https'}://${v}`
}

async function applyInstance() {
  const url = normalizeBaseUrl(els.baseUrl?.value)
  if (els.baseUrl) els.baseUrl.value = url
  await chrome.storage.sync.set({ [STORAGE_KEYS.baseUrl]: url })
  setSettingsStatus(t('connecting'), false)
  await loadNotebooks(selectedNotebookId)
  if (connected) {
    setSettingsStatus(t('connectedToUrl', url), false)
  }
  if (state === 'idle') render()
}

function updateConnBadge() {
  if (!els.connBadge) return
  els.connBadge.hidden = !connected
  if (els.connLabel) els.connLabel.textContent = connected ? t('connected') : t('disconnected')
}

function setSettingsStatus(msg, isError) {
  if (!els.settingsStatus) return
  els.settingsStatus.hidden = !msg
  els.settingsStatus.textContent = msg || ''
  els.settingsStatus.className = `settings-status${isError ? ' is-error' : ' is-ok'}`
}

function applyInstanceConfigVisibility() {
  if (ALLOW_INSTANCE_CONFIG) return
  els.settingsPanel?.setAttribute('hidden', '')
  els.settingsBtn?.setAttribute('hidden', '')
  if (els.baseUrl) els.baseUrl.value = DEFAULT_BASE
}

function selectionBlockHtml() {
  if (selectionText) {
    return `<div class="selection-panel has-text" id="selectionSlot">
      <div class="selection-head">
        <span class="status live"><span class="pulse-dot sky"></span> ${escapeHtml(t('selectionDetected'))}</span>
        <button type="button" class="clear-btn" id="clearSel">${escapeHtml(t('ignore'))}</button>
      </div>
      <div class="selection-body"${rtlAttrs(selectionText)}>「 ${escapeHtml(selectionText)} 」</div>
    </div>`
  }
  return `<div class="selection-hint" id="selectionSlot">
    <p>${escapeHtml(t('selectionHint'))}</p>
  </div>`
}

function actionsBlockHtml() {
  const hasSel = Boolean(selectionText)
  const blocked = pageRestricted || pageNoAccess
  const contentScriptWarning =
    !contentScriptReady && !blocked
      ? `<div class="cs-warning">${escapeHtml(t('contentScriptMissing'))}</div>`
      : ''
  return `${contentScriptWarning}<div class="actions" id="actionsSlot">
    ${
      hasSel
        ? `<button type="button" class="btn btn-sky" id="clipSelBtn">
            ${ICON_SELECT} ${escapeHtml(t('clipSelection'))}
          </button>`
        : ''
    }
    <button type="button" class="btn ${hasSel ? 'btn-secondary' : 'btn-primary'}" id="clipPageBtn" ${blocked ? 'disabled' : ''}>
      ${ICON_CLIP} ${escapeHtml(t('clipPage'))}
    </button>
    <button type="button" class="btn-link link-only" id="clipLinkBtn" ${blocked ? 'disabled' : ''}>
      ${ICON_LINK} ${escapeHtml(t('saveLinkOnly'))}
    </button>
  </div>`
}

function bindIdleHandlers() {
  document.getElementById('notebookSelect')?.addEventListener('change', async (e) => {
    selectedNotebookId = e.target.value || ''
    await chrome.storage.sync.set({ [STORAGE_KEYS.notebookId]: selectedNotebookId })
  })
  document.getElementById('clearSel')?.addEventListener('click', () => void clearSelection())
  document
    .getElementById('clipSelBtn')
    ?.addEventListener('click', () => void runAnalyze('selection'))
  document.getElementById('clipPageBtn')?.addEventListener('click', () => void runAnalyze('page'))
  document.getElementById('clipLinkBtn')?.addEventListener('click', () => void runAnalyze('link'))

  document.querySelector('.page-favicon')?.addEventListener('error', function () {
    this.remove()
  })

  document.getElementById('openLoginInlineBtn')?.addEventListener('click', () => {
    chrome.tabs.create({ url: apiBase() })
  })

  document.getElementById('openSettingsInlineBtn')?.addEventListener('click', () => {
    els.settingsPanel.hidden = false
    els.baseUrl?.focus()
  })

  document.getElementById('grantAccessBtn')?.addEventListener('click', async () => {
    const granted = await requestAllSitesAccess()
    if (!granted) return
    await refreshPageContext()
    await syncPickMode()
    render()
  })
}

async function clearSelection() {
  selectionText = ''
  if (activeTabId) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        func: () => window.getSelection()?.removeAllRanges(),
      })
    } catch {
      // some pages refuse injection: the page selection just stays
    }
  }
  updateSelectionUI()
}

function updateSelectionUI() {
  const slot = document.getElementById('selectionSlot')
  const actions = document.getElementById('actionsSlot')
  if (!slot || !actions || state !== 'idle') {
    render()
    return
  }
  slot.outerHTML = selectionBlockHtml()
  actions.outerHTML = actionsBlockHtml()
  bindIdleHandlers()
}

function renderIdle() {
  const restrictedBlock = pageRestricted
    ? `<div class="restricted-note">${escapeHtml(t('restrictedPage'))}</div>`
    : ''

  const authHint =
    !connected && errorMessage
      ? `<div class="auth-hint">${escapeHtml(errorMessage)}
          <div style="margin-top:8px"><button type="button" class="btn btn-secondary btn-sm" id="openLoginInlineBtn">${escapeHtml(t('openMemento'))} ↗</button>
            ${ALLOW_INSTANCE_CONFIG ? `<button type="button" class="btn-link" id="openSettingsInlineBtn">${escapeHtml(t('instanceSettings'))}</button>` : ''}</div>
        </div>`
      : ''

  const csWarning =
    !contentScriptReady && !pageRestricted && !pageNoAccess
      ? `<div class="cs-warning">${escapeHtml(t('contentScriptMissing'))}</div>`
      : ''

  const accessBlock = pageNoAccess
    ? `<div class="cs-warning" id="accessNotice">
        <div>${escapeHtml(t('tabAccessNeeded'))}</div>
        <button type="button" class="btn btn-secondary btn-sm" id="grantAccessBtn" style="margin-top:8px">${escapeHtml(t('allowAllSites'))}</button>
        <div style="margin-top:6px;opacity:.8">${escapeHtml(t('allowAllSitesHint'))}</div>
      </div>`
    : ''

  els.screen.innerHTML = `
    ${restrictedBlock}
    ${authHint}
    ${accessBlock}
    ${csWarning}

    <div>
      <span class="label">${escapeHtml(t('destinationNotebook'))}</span>
      ${notebookSelectHtml()}
    </div>

    <div class="page-card">
      <span class="sub">${escapeHtml(t('activePage'))}</span>
      <div class="page-row">
        ${pageFavicon ? `<img src="${escapeHtml(pageFavicon)}" alt="" class="page-favicon" />` : ''}
        <div class="page-text">
          <div class="title"${rtlAttrs(pageTitle)}>${escapeHtml(pageTitle || '—')}</div>
          <div class="url">${escapeHtml(pageUrl || '—')}</div>
        </div>
      </div>
    </div>

    ${selectionBlockHtml()}
    ${actionsBlockHtml()}
  `
  bindIdleHandlers()
}

function renderLoading(label) {
  els.screen.innerHTML = `
    <div class="center-state">
      <div class="spinner-wrap">
        <div class="spinner-ring"></div>
        <div class="spinner"></div>
      </div>
      <div>
        <div class="state-title">${escapeHtml(t('analyzingSource'))}</div>
        <div class="state-sub">${escapeHtml(label || t('statusAnalyzing'))}</div>
        <div class="state-detail">${escapeHtml(t('processingDetail'))}</div>
      </div>
    </div>
  `
}

function renderConfirm() {
  const excerpt = analyzeResult?.excerpt || ''
  const summary = analyzeResult?.summary || ''
  const tags = analyzeResult?.tags || []
  const reading = formatReadingTime(analyzeResult?.readingTime)
  const tagsHtml = tags.map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('')

  // The summary may contain AI-written Markdown; the excerpt is plain text.
  const summaryHtml = summary ? renderMarkdownSafe(summary) : ''
  const excerptHtml = excerpt && pendingClipType !== 'link' ? escapePlainText(excerpt) : ''

  els.screen.innerHTML = `
    <div class="confirm-panel">
      <span class="label">${escapeHtml(t('previewBeforeSave'))}</span>
      <label class="field">
        <span>${escapeHtml(t('noteTitleLabel'))}</span>
        <input id="titleInput" type="text" value="${escapeHtml(editableTitle)}" maxlength="300" />
      </label>
      ${reading ? `<div class="meta-row"><span class="reading-time">${escapeHtml(reading)}</span></div>` : ''}
      ${tagsHtml ? `<div class="tags preview-tags">${tagsHtml}</div>` : ''}
      ${
        summaryHtml
          ? `<section class="preview-block summary-block"${rtlAttrs(summary)}>
        <header class="preview-block-head"><span class="dot dot-summary"></span>${escapeHtml(t('summaryLabel'))}</header>
        <div class="preview-block-body md">${summaryHtml}</div>
      </section>`
          : ''
      }
      ${
        excerptHtml
          ? `<section class="preview-block excerpt-block"${rtlAttrs(excerpt)}>
        <header class="preview-block-head"><span class="dot dot-excerpt"></span>${escapeHtml(t('excerptLabel'))}</header>
        <div class="preview-block-body md md-excerpt excerpt-plain">${excerptHtml}</div>
      </section>`
          : ''
      }
    </div>
    <div class="actions">
      <button type="button" class="btn btn-primary" id="saveBtn">${escapeHtml(t('saveToMemento'))}</button>
      <button type="button" class="btn-link" id="cancelConfirmBtn">${escapeHtml(t('back'))}</button>
    </div>
  `

  document.getElementById('titleInput')?.addEventListener('input', (e) => {
    editableTitle = e.target.value
  })
  document.getElementById('saveBtn')?.addEventListener('click', () => void runSave())
  document.getElementById('cancelConfirmBtn')?.addEventListener('click', async () => {
    state = 'idle'
    analyzeResult = null
    await syncPickMode()
    render()
  })
}

function renderSuccess() {
  const nb = notebooks.find((n) => n.id === selectedNotebookId)
  const tagsHtml = successTags.map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join('')
  const reading = formatReadingTime(analyzeResult?.readingTime)

  els.screen.innerHTML = `
    <div class="center-state" style="justify-content:flex-start;padding-top:12px">
      <div class="success-icon">✓</div>
      <div>
        <span class="badge-ok">${escapeHtml(t('noteSaved'))}</span>
        <div class="note-title"${rtlAttrs(successTitle)}>${escapeHtml(successTitle)}</div>
        <div class="state-detail">${escapeHtml(t('sentToNotebook', nb?.name || ''))}</div>
        ${reading ? `<div class="state-detail">${escapeHtml(reading)}</div>` : ''}
      </div>
      ${tagsHtml ? `<div class="tags">${tagsHtml}</div>` : ''}
    </div>
    <div class="actions">
      <button type="button" class="btn btn-primary" id="viewBtn">${escapeHtml(t('viewInMemento'))} ↗</button>
      <button type="button" class="btn-link" id="againBtn">${escapeHtml(t('clipAnother'))}</button>
    </div>
  `
  document.getElementById('viewBtn')?.addEventListener('click', () => {
    if (lastNoteUrl) chrome.tabs.create({ url: `${apiBase()}${lastNoteUrl}` })
  })
  document.getElementById('againBtn')?.addEventListener('click', async () => {
    state = 'idle'
    analyzeResult = null
    await refreshPageContext()
    await syncPickMode()
    render()
  })
}

function renderError() {
  els.screen.innerHTML = `
    <div class="center-state">
      <div class="error-icon">!</div>
      <div>
        <div class="state-title" style="color:#ef4444">${escapeHtml(t('failure'))}</div>
        <div class="state-detail">${escapeHtml(errorMessage || t('genericError'))}</div>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="btn btn-danger" id="retryBtn">${escapeHtml(t('retry'))}</button>
      <button type="button" class="btn-link" id="backIdleBtn">${escapeHtml(t('back'))}</button>
    </div>
  `
  document.getElementById('retryBtn')?.addEventListener('click', () => {
    if (analyzeResult) void runSave()
    else void runAnalyze(pendingClipType)
  })
  document.getElementById('backIdleBtn')?.addEventListener('click', async () => {
    state = 'idle'
    errorMessage = ''
    analyzeResult = null
    await refreshPageContext()
    await syncPickMode()
    render()
  })
}

function render() {
  if (state === 'loading' || state === 'saving') {
    return renderLoading(state === 'saving' ? t('statusSaving') : t('statusAnalyzing'))
  }
  if (state === 'confirm') return renderConfirm()
  if (state === 'success') return renderSuccess()
  if (state === 'error') return renderError()
  renderIdle()
}

async function runAnalyze(type) {
  pendingClipType = type
  state = 'loading'
  await setPickModeOnTab(false)
  render()
  try {
    await ensureApiPermission()
    await chrome.storage.sync.set({
      [STORAGE_KEYS.baseUrl]: apiBase(),
      [STORAGE_KEYS.notebookId]: selectedNotebookId,
    })

    if (type === 'selection') {
      if (!selectionText) throw new Error(t('errNoSelection'))
      await refreshPageContext()
    } else if (type === 'page') {
      // The HTML is only read here, on an explicit click.
      await refreshPageContext({ withHtml: true })
    }

    let analyzeBody
    if (type === 'link') {
      analyzeBody = { url: pageUrl, title: pageTitle, mode: 'link' }
    } else if (type === 'selection' && selectionText) {
      analyzeBody = { url: pageUrl, title: pageTitle, mode: 'selection', selection: selectionText }
    } else {
      analyzeBody = { url: pageUrl, html: pageHtml, title: pageTitle, mode: 'article' }
    }

    logDiag('analyze request', `${type} url=${pageUrl?.slice(0, 60)}`)
    const analyzeRes = await fetch(`${apiBase()}/api/clip/analyze`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(analyzeBody),
    })
    const analysis = await analyzeRes.json()
    if (!analyzeRes.ok) throw new Error(analysis.error || t('errAnalyzeFailed'))

    analyzeResult = analysis
    editableTitle = analysis.title || pageTitle || pageDomain
    state = 'confirm'
    logDiag('analyze ok', `title=${analysis.title?.slice(0, 40)}`)
    render()
  } catch (e) {
    errorMessage = e.message || t('errNetwork')
    state = 'error'
    logDiag('analyze error', errorMessage)
    render()
  }
}

async function runSave() {
  if (!analyzeResult) return
  state = 'saving'
  render()
  try {
    const title = (editableTitle || analyzeResult.title || pageTitle || pageDomain).trim()
    const saveRes = await fetch(`${apiBase()}/api/clip/save`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: pageUrl,
        title,
        content: analyzeResult.content,
        summary: analyzeResult.summary,
        tags: analyzeResult.tags || [],
        notebookId: selectedNotebookId || undefined,
      }),
    })
    const saved = await saveRes.json()
    if (!saveRes.ok) throw new Error(saved.error || t('errSaveFailed'))

    successTitle = title
    successTags = analyzeResult.tags || []
    lastNoteId = saved.noteId
    lastNoteUrl = saved.noteUrl
    state = 'success'
    logDiag('save ok', `noteId=${lastNoteId}`)
    render()
  } catch (e) {
    errorMessage = e.message || t('errNetwork')
    state = 'error'
    logDiag('save error', errorMessage)
    render()
  }
}

async function rereadTab() {
  if (state !== 'idle') return
  await refreshPageContext()
  await syncPickMode()
  render()
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'SELECTION_CHANGED') {
    logDiag('SELECTION_CHANGED received', `len=${msg.text?.length || 0}`)
    applySelectionFromMessage(msg)
  } else if (msg?.type === 'TAB_GRANTED') {
    void rereadTab()
  }
})

// Watch storage in case a runtime message was lost.
storageArea().onChanged.addListener((changes) => {
  if (changes[SESSION_KEY]?.newValue) {
    logDiag('storage changed event')
    applySelectionFromMessage(changes[SESSION_KEY].newValue, { fromStorage: true })
  }
})

chrome.tabs.onActivated.addListener(async () => {
  if (state !== 'idle') return
  logDiag('tabs.onActivated')
  // Back from the sign-in tab: try loading the notebooks again.
  if (!connected) await loadNotebooks(selectedNotebookId)
  await refreshPageContext()
  await syncPickMode()
  render()
})

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'complete' || state !== 'idle') return
  const tab = await getActiveTab()
  if (tab?.id === tabId) {
    logDiag('tabs.onUpdated complete')
    await refreshPageContext()
    await syncPickMode()
    render()
  }
})

els.settingsBtn?.addEventListener('click', () => {
  if (!ALLOW_INSTANCE_CONFIG) return
  els.settingsPanel.hidden = !els.settingsPanel.hidden
})

els.diagToggle?.addEventListener('click', () => {
  diagOpen = !diagOpen
  if (els.diagPanel) els.diagPanel.hidden = !diagOpen
  if (els.diagToggle) els.diagToggle.setAttribute('aria-expanded', String(diagOpen))
})

els.copyDiagBtn?.addEventListener('click', () => void copyDiagnostics())

document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const url = btn.getAttribute('data-url')
    if (url && els.baseUrl) els.baseUrl.value = url
  })
})

els.applyInstanceBtn?.addEventListener('click', () => void applyInstance())
els.openLoginBtn?.addEventListener('click', () => {
  chrome.tabs.create({ url: apiBase() })
})

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible') {
    if (state === 'idle') {
      logDiag('visibility visible')
      if (!connected) await loadNotebooks(selectedNotebookId)
      await refreshPageContext()
      await syncPickMode()
      render()
    }
  } else if (document.visibilityState === 'hidden') {
    await setPickModeOnTab(false)
  }
})

document.addEventListener('DOMContentLoaded', async () => {
  applyDocumentLocale()
  applyInstanceConfigVisibility()
  applyShellI18n()
  hideDiagnosticsIfNeeded()
  await loadSettings()
  try {
    await ensureApiPermission()
  } catch (e) {
    errorMessage = e.message
    connected = false
    updateConnBadge()
  }
  await refreshPageContext()
  await syncPickMode()
  render()
})
