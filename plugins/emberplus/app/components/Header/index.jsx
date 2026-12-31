import React from 'react'

import { DeviceSelect } from '../DeviceSelect'

import './style.css'

export function Header ({ deviceId, onDeviceChange }) {
  return (
    <header className='Header'>
      <DeviceSelect value={deviceId} onChange={onDeviceChange} />
    </header>
  )
}
