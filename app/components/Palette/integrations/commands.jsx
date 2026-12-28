import React from 'react'
import * as api from '../../../api'

import { OPEN_EVENT } from '../../CommandModal'

const CACHE_TTL_MS = 2000

let cache
let cachedAt = 0

async function listCommands () {
  if (cache && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cache
  }
  const bridge = await api.load()
  cache = (await bridge.commands.executeCommand('commands.listCommands')) || []
  cachedAt = Date.now()
  return cache
}

/**
 * Execute a command from the palette
 * and handle its return value
 * 
 * @param { string } command 
 * @returns 
 */
async function run (command) {
  const bridge = await api.load()

  /*
  If the command requires arguments, emit an event to open a modal
  rather than executing the command directly
  */
  if (command.args?.prefixItems?.length || (command.args?.minItems ?? 0) > 0) {
    bridge.events.emitLocally(OPEN_EVENT, command)
    return
  }

  try {
    const result = await bridge.commands.executeCommand(command.id)
    if (result == null) {
      return
    }

    /*
    Show the command's return value as
    a notification if it's not null
    */
    bridge.messages.createSuccessMessage({
      text: `${command.id}: ${result === undefined ? 'Done' : JSON.stringify(result)}`,
      local: true,
      force: true
    })
  } catch (err) {
    bridge.messages.createWarningMessage({ text: `${command.id}: ${err.message}`, local: true, force: true })
  }
}

function CommandRow ({ command }) {
  return (
    <div className='Palette-row--commandRow' onClick={() => run(command)}>
      <div className='Palette-row--commandRow-label'>{command.label}</div>
      <div className='Palette-row--commandRow-id'>{command.id}</div>
    </div>
  )
}

async function getCommands (query) {
  const normalizedQuery = query.trim().toLowerCase()

  return (await listCommands())
    .filter(command =>
      command.id.toLowerCase().includes(normalizedQuery) ||
      command.label.toLowerCase().includes(normalizedQuery) ||
      command.description.toLowerCase().includes(normalizedQuery)
    )
    .map(command => <CommandRow key={command.id} command={command} />)
}

/**
 * Only queried when the input starts with the prefix
 * @type {{
 *  label: String,
 *  prefix: String,
 *  get: () => React.Component[]
 * }}
 */
export default {
  label: 'Commands',
  prefix: '>',
  get: ({ query }) => getCommands(query)
}
