// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

import bridge from 'bridge'

const DEFAULT_RUNDOWN_ID = 'RUNDOWN_ROOT'

/**
 * Insert an item below the last selected item, or at the
 * end of the main rundown if there's no selection
 * @param { String } itemId
 */
export async function insertBelowSelection (itemId) {
  const selection = await bridge.client.selection.getSelection()
  const selectedId = selection?.[selection.length - 1]
  const selectedItem = selectedId ? await bridge.items.getItem(selectedId) : undefined

  if (!selectedItem?.parent) {
    await bridge.commands.executeCommand('rundown.appendItem', DEFAULT_RUNDOWN_ID, itemId)
    return
  }

  const parent = await bridge.items.getItem(selectedItem.parent)
  const index = (parent?.children || []).indexOf(selectedId) + 1
  await bridge.commands.executeCommand('rundown.moveItem', selectedItem.parent, index, itemId)
}
