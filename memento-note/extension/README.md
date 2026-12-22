# Memento Web Clipper (browser extension)

A web clipper with a **side panel**: the panel stays open while you highlight text on the page.
It talks to your own Memento server.

## Languages

The extension follows the **browser UI language** (`chrome.i18n.getUILanguage`), with the same 15
locales as the Memento app: `de`, `en`, `es`, `fr`, `it`, `pt`, `nl`, `pl`, `ru`, `zh`, `ja`, `ko`,
`ar`, `fa`, `hi`.

The texts are in `extension/i18n/translations.json`. After a change, run
`node extension/scripts/build-extension-locales.mjs`, which writes `extension/_locales`.

## Install from source

### Chrome

1. `chrome://extensions`
2. **Developer mode** → **Load unpacked** → folder `memento-note/extension`
3. Pin the Memento icon

> Requires Chrome **116+** (Side Panel API).

### Firefox

```bash
# With web-ext (https://extensionworkshop.com/)
npx web-ext run --source-dir memento-note/extension
```

Or `about:debugging` → **This Firefox** → **Load Temporary Add-on** → select `manifest.json`.

> Requires Firefox **115+** (MV3 and sidebarAction).

## Your Memento server

- Gear icon → server URL (`http://localhost:3000` by default, or a LAN or public address) →
  **Apply and reconnect**
- Sign in to Memento in the browser on **the same URL**

## Usage

1. Open a normal web page (not `chrome://`)
2. Click the Memento icon to open the side panel
3. Pick a **notebook**
4. Optional: highlight text, then **Clip selection**
5. Or **Clip this page** (full article with AI summary)
6. Or **Save link only**
7. **Review**: editable title, summary, excerpt, reading time, then **Save to Memento**

## Troubleshooting

| Problem                    | Solution                                                                  |
| -------------------------- | ------------------------------------------------------------------------- |
| No notebooks / 401         | **Open Memento** on the same URL and sign in                              |
| `localhost` vs `127.0.0.1` | Use **the same** URL everywhere (session cookies)                         |
| No selection               | Reload the page after installing; highlight on the page, not in the panel |
| Browser system pages       | Not possible: open a normal http(s) site                                  |

## Right-to-left languages

Direction and language are detected automatically; the preview renders RTL text with Vazirmatn.

## Packages for the extension stores

The source folder `extension/` shows a diagnostics panel. A store package hides it and opens on the
server set with `MEMENTO_URL`: on Chrome each user can enter another one, on Firefox the package is
locked to it. The builds only write to `dist-*` and the archives, never to the source.

```bash
MEMENTO_URL=https://notes.example.com node extension/scripts/build-chrome-store.mjs  # memento-web-clipper-chrome-store.zip
MEMENTO_URL=https://notes.example.com node extension/scripts/build-firefox.mjs       # memento-web-clipper-firefox.xpi
```

Each build:

- sets the default server to `MEMENTO_URL`, hides the diagnostics (and, on Firefox, the server
  settings), and removes the localhost presets from the HTML;
- removes Google Fonts from the HTML (no third-party request);
- ships only an **allow list** of files (manifest, background, content, i18n, sidepanel.*,
  `_locales`, icons);
- applies minimal permissions: `activeTab`, `scripting`, `storage` (plus `sidePanel` on Chrome),
  `host_permissions` limited to `MEMENTO_URL`, `optional_host_permissions` for another server or for
  all http(s) sites (asked by a click in the panel), **no** static `content_scripts` and no `tabs`;
- fails if a check is not met (localhost in the manifest, forbidden file, Chrome-only key in the
  Firefox package).

Differences: **Chrome** uses `side_panel` and a `service_worker` (Chrome 116+); **Firefox** uses
`sidebar_action`, `background.scripts`, `gecko.id` and `data_collection_permissions` (Firefox
140+).

## Privacy

What the extension reads, sends and keeps: [PRIVACY.md](PRIVACY.md).

## APIs used

- `GET /api/clip/notebooks`
- `POST /api/clip/analyze`
- `POST /api/clip/save`
