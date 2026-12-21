import React from 'react'
import * as api from '../../api'
import { AgentChat } from './AgentChat'

jest.mock('../../api', () => ({ load: jest.fn() }))
jest.mock('uuid', () => ({ v4: () => 'frame-id' }))
jest.mock('../Frame', () => ({ Frame: () => null }))
jest.mock('../Icon', () => ({ Icon: () => null }))

afterEach(() => jest.restoreAllMocks())

test('sends a new session query with positional arguments', async () => {
  const session = { id: 'session-id', version: 1 }
  let finish
  const fetched = new Promise(resolve => { finish = resolve })
  const executeCommand = jest.fn(async command => {
    if (command === 'agent.createSession') return session
    if (command === 'agent.getSession') {
      finish()
      return session
    }
  })
  api.load.mockResolvedValue({ commands: { executeCommand } })

  jest.spyOn(React, 'useContext').mockReturnValue([{}])
  jest.spyOn(React, 'useState')
    .mockReturnValueOnce([undefined, jest.fn()])
    .mockReturnValueOnce([undefined, jest.fn()])
    .mockReturnValueOnce(['  Hello agent  ', jest.fn()])
    .mockReturnValueOnce(['', jest.fn()])
    .mockReturnValueOnce([false, jest.fn()])
  jest.spyOn(React, 'useRef').mockImplementation(value => ({ current: value }))
  jest.spyOn(React, 'useEffect').mockImplementation(() => {})

  const component = AgentChat({ onSession: jest.fn(), onThinkingChange: jest.fn() })
  const form = React.Children.toArray(component.props.children).find(child => child.type === 'form')
  form.props.onSubmit({ preventDefault: jest.fn() })

  await fetched
  expect(executeCommand).toHaveBeenCalledWith('agent.query', 'session-id', 'Hello agent')
})