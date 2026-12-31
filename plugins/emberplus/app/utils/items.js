import bridge from 'bridge'

import { insertBelowSelection } from '../../../shared/utils/rundown'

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
 * @param { String } deviceId
 * @param { any } node A parameter from the tree
 * @param { String? } targetId An item for the trigger to play
 * @returns {{ type: String, data: any }}
 */
export function makeTriggerItem (deviceId, node, targetId) {
  return {
    type: 'bridge.emberplus.trigger',
    data: {
      name: `When ${node.label} changes`,
      targetId,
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
 * Create an item and insert it
 * below the current selection
 * @param {{ type: String, data: any }} init
 */
export async function insertItem ({ type, data }) {
  const itemId = await bridge.items.createItem(type, data)
  await insertBelowSelection(itemId)
}
