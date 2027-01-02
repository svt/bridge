import React from 'react'

import { useDevices } from '../../hooks/useDevices'

export function DeviceSelect ({ value, onChange = () => {} }) {
  const devices = useDevices()

  return (
    <select className='u-width--100pct Select--small' value={value || ''} onChange={e => onChange(e.target.value)}>
      <option value='' disabled>Select a device</option>
      {
        devices.map(device => (
          <option key={device.id} value={device.id}>
            {device.name}{device.isConnected ? '' : ' (offline)'}
          </option>
        ))
      }
    </select>
  )
}
