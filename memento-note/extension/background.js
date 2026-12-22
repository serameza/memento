/**
 * Background script: opens the side panel when the toolbar icon is clicked.
 * Chrome uses the Side Panel API; Firefox has no sidePanel API and toggles the sidebar.
 */
const sidePanelApi = chrome['sidePanel']

function enableSidePanelOnActionClick() {
  sidePanelApi.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})
}

if (sidePanelApi?.setPanelBehavior) {
  chrome.runtime.onInstalled.addListener(enableSidePanelOnActionClick)
  chrome.runtime.onStartup.addListener(enableSidePanelOnActionClick)
} else if (chrome.sidebarAction?.toggle) {
  chrome.action.onClicked.addListener(() => {
    chrome.sidebarAction.toggle()
  })
}
