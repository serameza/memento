/** Loads Excalidraw with the fonts of this server: by default it takes them from a CDN. */
export function loadExcalidraw() {
  ;(window as Window & { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH =
    '/vendor/excalidraw/'
  return import('@excalidraw/excalidraw')
}
