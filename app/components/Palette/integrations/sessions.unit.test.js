import sessions from './sessions'
import * as api from '../../../api'

jest.mock('../../../api', () => ({ load: jest.fn() }))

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