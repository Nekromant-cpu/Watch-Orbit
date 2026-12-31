const api = globalThis.browser ?? chrome
async function launch() {
  const url = api.runtime.getURL('index.html')
  const { orbitTab } = await api.storage.session.get('orbitTab')
  const open = orbitTab && (await api.tabs.get(orbitTab).catch(() => null))
  if (open?.url === url) {
    await api.windows.update(open.windowId, { focused: true })
    return api.tabs.update(orbitTab, { active: true })
  }
  const tab = await api.tabs.create({ url })
  await api.storage.session.set({ orbitTab: tab.id })
}
api.action.onClicked.addListener(launch)
api.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') launch()
})
