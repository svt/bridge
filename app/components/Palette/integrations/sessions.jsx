import React from 'react'
import * as api from '../../../api'

function SessionRow ({ session, onSelect }) {
  function handleClick (event) {
    event.stopPropagation()
    onSelect(session.id)
  }

  return (
    <div className='Palette-row--commandRow' onClick={handleClick}>
      <div className='Palette-row--commandRow-label'>{session.title}</div>
    </div>
  )
}

async function getSessions ({ query, agentAvailable, onSelectSession }) {
  if (!agentAvailable) return []

  let sessions
  try {
    const bridge = await api.load()
    sessions = await bridge.commands.executeCommand('agent.listSessions')
  } catch (_) {
    return []
  }
  const normalizedQuery = query.trim().toLowerCase()

  return (sessions || [])
    .filter(session =>
      (session.title || '').toLowerCase().includes(normalizedQuery) ||
      (session.id || '').toLowerCase().includes(normalizedQuery)
    )
    .map(session => <SessionRow key={session.id} session={session} onSelect={onSelectSession} />)
}

export default {
  label: 'Agent sessions',
  showWhenEmpty: true,
  get: getSessions
}