import React from 'react'
import bridge from 'bridge'

import { Header } from '../components/Header'
import { ParameterTree } from '../components/ParameterTree'

import { useDevices } from '../hooks/useDevices'

import * as items from '../utils/items'

export const Browser = () => {
  const devices = useDevices()
  const [selectedId, setSelectedId] = React.useState()

  const deviceId = devices.find(device => device.id === selectedId)?.id || devices[0]?.id

  async function handleSetValue (node) {
    items.insertItem(items.makeSetValueItem(deviceId, node))
  }

  async function handleTrigger (node) {
    const selection = await bridge.client.selection.getSelection()
    items.insertItem(items.makeTriggerItem(deviceId, node, selection?.[selection.length - 1]))
  }

  function handleContextMenu (e, node) {
    const spec = [
      ...(
        node.isWritable
          ? [{ type: 'item', label: 'Create set value', onClick: () => handleSetValue(node) }]
          : []
      ),
      { type: 'item', label: 'Create trigger', onClick: () => handleTrigger(node) },
      { type: 'divider' },
      { type: 'item', label: 'Copy path', onClick: () => bridge.client.clipboard.writeText(node.path) }
    ]

    bridge.ui.contextMenu.open(spec, bridge.ui.contextMenu.getPositionFromEvent(e))
  }

  if (!deviceId) {
    return <div className='View--center'>Add an Ember+ device in settings</div>
  }

  return (
    <div className='View--flex'>
      <Header deviceId={deviceId} onDeviceChange={setSelectedId} />
      <ParameterTree
        deviceId={deviceId}
        onContextMenu={handleContextMenu}
        getDragData={node => items.makeTriggerItem(deviceId, node)}
      />
    </div>
  )
}
