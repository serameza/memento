/**
 * Background script: opens the side panel when the toolbar icon is clicked.
 * - Chrome: sidePanel.open() from action.onClicked. Do not use openPanelOnActionClick: Chrome then
 *   does not grant activeTab, and the panel cannot read the page.
 * - Firefox has no sidePanel API: the button toggles the sidebar.
 */
const sidePanelApi = chrome['sidePanel']

chrome.action.onClicked.addListener((tab) => {
  if (sidePanelApi?.open) {
    sidePanelApi.open({ windowId: tab.windowId }).catch(() => {})
    // Panel already open: it reads the tab again, now that access is granted.
    chrome.runtime.sendMessage({ type: 'TAB_GRANTED' }).catch(() => {})
  } else {
    chrome.sidebarAction?.toggle()
  }
})
