import sessions from './sessions'
import commands from './commands'
import * as api from '../../../api'

jest.mock('../../../api', () => ({ load: jest.fn() }))
jest.mock('../../CommandModal', () => ({ OPEN_EVENT: 'commandModal.open' }))

test('finds sessions by title or id and selects the matching session', async () => {
  const executeCommand = jest.fn().mockResolvedValue([
    { id: 'first-id', title: 'Rundown review' },
    { id: 'second-id', title: 'Graphics' }
  ])
  api.load.mockResolvedValue({ commands: { executeCommand } })
  const onSelectSession = jest.fn()

  const rows = await sessions.get({ query: 'RUNDOWN', agentAvailable: true, onSelectSession })
  expect(rows).toHaveLength(1)
  expect(rows[0].props.session.id).toBe('first-id')
  const element = rows[0].type(rows[0].props)
  const event = { stopPropagation: jest.fn() }
  element.props.onClick(event)
  expect(event.stopPropagation).toHaveBeenCalled()
  expect(onSelectSession).toHaveBeenCalledWith('first-id')
  expect(await sessions.get({ query: 'second-id', agentAvailable: true, onSelectSession })).toHaveLength(1)
  expect(executeCommand).toHaveBeenCalledWith('agent.listSessions')
})

test('does not query the agent when unavailable', async () => {
  api.load.mockClear()
  await expect(sessions.get({ query: '', agentAvailable: false })).resolves.toEqual([])
  expect(api.load).not.toHaveBeenCalled()
})

test('returns no results when listing sessions fails', async () => {
  api.load.mockResolvedValue({ commands: { executeCommand: jest.fn().mockRejectedValue(new Error('Unavailable')) } })
  await expect(sessions.get({ query: '', agentAvailable: true })).resolves.toEqual([])
})

test('opens the modal for commands with arguments and reports other results', async () => {
  const commandList = [
    { id: 'required', label: 'Required', description: '', args: { minItems: 1, prefixItems: [{ type: 'string' }] } },
    { id: 'zero', label: 'Zero', description: '' },
    { id: 'false', label: 'False', description: '' },
    { id: 'null', label: 'Null', description: '' },
    { id: 'undefined', label: 'Undefined', description: '' },
    { id: 'optional', label: 'Optional', description: '', args: { minItems: 0, prefixItems: [{ type: 'string' }] } },
    { id: 'caspar.listServers', label: 'List servers', description: '', args: { prefixItems: [{ type: 'boolean' }], maxItems: 1 } },
    { id: 'failure', label: 'Failure', description: '' }
  ]
  const executeCommand = jest.fn(async id => {
    if (id === 'commands.listCommands') return commandList
    if (id === 'zero') return 0
    if (id === 'false') return false
    if (id === 'null') return null
    if (id === 'failure') throw new Error('Failed')
  })
  const emitLocally = jest.fn()
  const createSuccessMessage = jest.fn()
  const createWarningMessage = jest.fn()
  api.load.mockResolvedValue({
    commands: { executeCommand },
    events: { emitLocally },
    messages: { createSuccessMessage, createWarningMessage }
  })

  const rows = await commands.get({ query: '' })
  for (const row of rows) {
    await row.type(row.props).props.onClick()
  }

  expect(executeCommand).not.toHaveBeenCalledWith('required')
  expect(executeCommand).not.toHaveBeenCalledWith('optional')
  expect(executeCommand).not.toHaveBeenCalledWith('caspar.listServers')
  expect(emitLocally).toHaveBeenNthCalledWith(1, 'commandModal.open', commandList[0])
  expect(emitLocally).toHaveBeenNthCalledWith(2, 'commandModal.open', commandList[5])
  expect(emitLocally).toHaveBeenNthCalledWith(3, 'commandModal.open', commandList[6])
  expect(emitLocally).toHaveBeenCalledTimes(3)
  expect(executeCommand).toHaveBeenCalledWith('null')
  expect(executeCommand).toHaveBeenCalledWith('undefined')
  expect(createSuccessMessage).toHaveBeenCalledTimes(2)
  expect(createSuccessMessage).toHaveBeenCalledWith({ text: 'zero: 0', local: true, force: true })
  expect(createSuccessMessage).toHaveBeenCalledWith({ text: 'false: false', local: true, force: true })
  expect(createWarningMessage).toHaveBeenCalledWith({ text: 'failure: Failed', local: true, force: true })
})