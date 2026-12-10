import React from 'react'

import { Icon } from '../Icon'
import './style.css'

export function SessionList ({ sessions, onSelect, onDelete }) {
  return (
    <div className='SessionList'>
      {sessions.length === 0 && <div className='SessionList-empty'>No sessions yet</div>}
      {sessions.map(session => (
        <div className='SessionList-session' key={session.id}>
          <div className='SessionList-name' onClick={() => onSelect(session)}>{session.title}</div>
          <div className='SessionList-delete' title='Delete session' aria-label='Delete session' onClick={() => onDelete(session)}><Icon name='close' /></div>
        </div>
      ))}
    </div>
  )
}