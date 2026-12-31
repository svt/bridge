import React from 'react'
import bridge from 'bridge'

import { ParameterTree } from '../components/ParameterTree'
import { DeviceSelect } from '../components/DeviceSelect'
import { useDevices } from '../hooks/useDevices'

import * as items from '../utils/items'

export const Browser = () => {
  const devices = useDevices()
  const [selectedId, setSelectedId] = React.useState()

  const deviceId = devices.find(device => device.id === selectedId)?.id || devices[0]?.id

  async function handleSetValue (node) {
    items.appendItem(items.makeSetValueItem(deviceId, node))
  }

  async function handleTrigger (node) {
    items.appendItem(await items.makeTriggerItem(deviceId, node))
  }

  function renderActions (node) {
    return (
      <>
        {
          node.isWritable &&
          <button className='Button Button--ghost' onClick={() => handleSetValue(node)}>
            Set value
          </button>
        }
        <button className='Button Button--ghost' onClick={() => handleTrigger(node)}>
          Trigger
        </button>
        <button className='Button Button--ghost' onClick={() => bridge.client.clipboard.writeText(node.path)}>
          Copy path
        </button>
      </>
    )
  }

  if (!deviceId) {
    return <div className='View--center'>Add an Ember+ device in the settings</div>
  }

  return (
    <div className='View--flex'>
      <DeviceSelect value={deviceId} onChange={setSelectedId} />
      <ParameterTree
        deviceId={deviceId}
        renderActions={renderActions}
        getDragData={node => node.isWritable && items.makeSetValueItem(deviceId, node)}
      />
    </div>
  )
}
