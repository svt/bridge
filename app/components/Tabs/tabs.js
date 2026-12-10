export function findTabById (tabs, id) {
  return tabs.find(tab => String(tab.id) === id)
}
