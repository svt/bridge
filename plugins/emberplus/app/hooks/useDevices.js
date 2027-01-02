import React from 'react'

import { SharedContext } from '../sharedContext'

/**
 * Get the configured devices
 * along with their statuses
 * @returns {{ id: String, name: String, isConnected: Boolean }[]}
 */
export function useDevices () {
  const [state] = React.useContext(SharedContext)
  const plugin = state?.plugins?.[window.PLUGIN.name]

  return (plugin?.settings?.devices || []).map(device => ({
    id: device.id,
    name: device.name || device.host || 'Unnamed device',
    isConnected: !!plugin?.status?.[device.id]?.isConnected
  }))
}
