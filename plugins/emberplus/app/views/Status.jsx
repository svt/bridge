import React from 'react'

import { useDevices } from '../hooks/useDevices'

export const Status = () => {
  const devices = useDevices()

  return (
    <div className='View--flex'>
      {
        devices.map(device => (
          <div key={device.id} className='Status-row'>
            <span>{device.name}</span>
            <span>{device.isConnected ? 'Connected' : 'Disconnected'}</span>
          </div>
        ))
      }
    </div>
  )
}
