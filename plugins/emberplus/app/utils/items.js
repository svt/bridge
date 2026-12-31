import bridge from 'bridge'

/**
 * @param { String } deviceId
 * @param { any } node A parameter from the tree
 * @returns {{ type: String, data: any }}
 */
export function makeSetValueItem (deviceId, node) {
  return {
    type: 'bridge.emberplus.setValue',
    data: {
      name: `Set ${node.label}`,
      emberplus: {
        device: deviceId,
        path: node.path,
        value: String(node.value ?? '')
      }
    }
  }
}

/**
 * Make a trigger targeting the
 * selected item, if there is one
 * @param { String } deviceId
 * @param { any } node A parameter from the tree
 * @returns { Promise.<{ type: String, data: any }> }
 */
export async function makeTriggerItem (deviceId, node) {
  const selection = await bridge.client.selection.getSelection()

  return {
    type: 'bridge.emberplus.trigger',
    data: {
      name: `When ${node.label} changes`,
      targetId: selection?.[0],
      emberplus: {
        device: deviceId,
        path: node.path,
        condition: 'change',
        compare: String(node.value ?? '')
      }
    }
  }
}

/**
 * Create an item and append
 * it to the main rundown
 * @param {{ type: String, data: any }} init
 */
export async function appendItem ({ type, data }) {
  const itemId = await bridge.items.createItem(type, data)
  bridge.commands.executeCommand('rundown.appendItem', 'RUNDOWN_ROOT', itemId)
}
