import React from 'react'
import * as api from '../../api'
import { AgentChat } from './AgentChat'
import { MessageContainer } from '../MessageContainer'
import { CommandModal } from '../CommandModal'

jest.mock('../../api', () => ({ load: jest.fn() }))
jest.mock('uuid', () => ({ v4: () => 'frame-id' }))
jest.mock('../Frame', () => ({ Frame: () => null }))
jest.mock('../Icon', () => ({ Icon: () => null }))
jest.mock('../MessageContainer/style.css', () => ({}))
jest.mock('../CommandModal/style.css', () => ({}))
jest.mock('../Modal', () => ({ Modal: () => null }))
jest.mock('../Message', () => ({
  TextMessage: () => null,
  SuccessMessage: () => null,
  WarningMessage: () => null,
  ProgressMessage: () => null
}))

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

test('only displays forced messages when messages are hidden', () => {
  const messages = [
    { id: 'normal', text: 'Normal', type: 'text' },
    { id: 'forced', text: 'Forced', type: 'success', force: true }
  ]
  jest.spyOn(React, 'useState').mockReturnValue([messages, jest.fn()])
  jest.spyOn(React, 'useRef').mockImplementation(value => ({ current: value }))
  jest.spyOn(React, 'useEffect').mockImplementation(() => {})

  const component = MessageContainer({ hideMessages: true })
  const rendered = React.Children.toArray(component.props.children)
  expect(rendered).toHaveLength(1)
  expect(rendered[0].props.text).toBe('Forced')
})

test('discards hidden ordinary messages while accepting forced messages', async () => {
  const handlers = {}
  const events = { on: jest.fn((event, handler) => { handlers[event] = handler }), off: jest.fn() }
  api.load.mockResolvedValue({ events })
  const setMessages = jest.fn()
  const effects = []
  jest.spyOn(React, 'useState').mockReturnValue([[], setMessages])
  jest.spyOn(React, 'useRef').mockImplementation(value => ({ current: value }))
  jest.spyOn(React, 'useEffect').mockImplementation(effect => { effects.push(effect) })

  MessageContainer({ hideMessages: true })
  effects.forEach(effect => effect())
  await Promise.resolve()
  expect(setMessages.mock.calls[0][0]([
    { id: 'normal', type: 'text' },
    { id: 'forced', type: 'success', force: true }
  ])).toEqual([{ id: 'forced', type: 'success', force: true }])
  setMessages.mockClear()

  handlers.message({ id: 'normal', type: 'text' })
  expect(setMessages).not.toHaveBeenCalled()
  const forced = { id: 'forced', type: 'success', force: true }
  handlers.message(forced)
  expect(setMessages).toHaveBeenCalledTimes(1)
  expect(setMessages.mock.calls[0][0]([])).toEqual([forced])
})

test.each([0, false, null, undefined, { value: 'result' }])('shows a submitted command result without a notification: %p', async result => {
  const createSuccessMessage = jest.fn()
  const executeCommand = jest.fn().mockResolvedValue(result)
  api.load.mockResolvedValue({ commands: { executeCommand }, messages: { createSuccessMessage } })
  const setOpen = jest.fn()
  const setResult = jest.fn()
  const setCompleted = jest.fn()
  jest.spyOn(React, 'useState')
    .mockReturnValueOnce([{ id: 'test.command', args: { minItems: 1, prefixItems: [{ type: 'string' }] } }, jest.fn()])
    .mockReturnValueOnce([true, setOpen])
    .mockReturnValueOnce([['argument'], jest.fn()])
    .mockReturnValueOnce([undefined, jest.fn()])
    .mockReturnValueOnce([undefined, setResult])
    .mockReturnValueOnce([false, setCompleted])
    .mockReturnValueOnce([false, jest.fn()])
  jest.spyOn(React, 'useEffect').mockImplementation(() => {})

  await CommandModal().props.children.props.onSubmit({ preventDefault: jest.fn() })
  expect(executeCommand).toHaveBeenCalledWith('test.command', 'argument')
  expect(createSuccessMessage).not.toHaveBeenCalled()
  expect(setResult).toHaveBeenCalledWith(result)
  expect(setCompleted).toHaveBeenCalledWith(true)
  expect(setOpen).not.toHaveBeenCalled()
})

test.each([0, false, null, undefined, { value: 'result' }])('displays the returned value in the command modal: %p', result => {
  jest.spyOn(React, 'useState')
    .mockReturnValueOnce([{ id: 'test.command' }, jest.fn()])
    .mockReturnValueOnce([true, jest.fn()])
    .mockReturnValueOnce([[], jest.fn()])
    .mockReturnValueOnce([undefined, jest.fn()])
    .mockReturnValueOnce([result, jest.fn()])
    .mockReturnValueOnce([true, jest.fn()])
    .mockReturnValueOnce([false, jest.fn()])
  jest.spyOn(React, 'useEffect').mockImplementation(() => {})

  const form = CommandModal().props.children
  const [body, footer] = React.Children.toArray(form.props.children)
  const output = React.Children.toArray(body.props.children).find(child => child.type === 'pre')
  const buttons = React.Children.toArray(footer.props.children)
  expect(output.props.children).toBe(result === undefined ? 'Done' : JSON.stringify(result, null, 2))
  expect(buttons).toHaveLength(1)
  expect(buttons[0].props.children).toBe('Close')
})

test('clears the previous result when opening a command', async () => {
  const events = { on: jest.fn(), off: jest.fn() }
  api.load.mockResolvedValue({ events })
  const setOpen = jest.fn()
  const setResult = jest.fn()
  const setCompleted = jest.fn()
  jest.spyOn(React, 'useState')
    .mockReturnValueOnce([undefined, jest.fn()])
    .mockReturnValueOnce([false, setOpen])
    .mockReturnValueOnce([[], jest.fn()])
    .mockReturnValueOnce([undefined, jest.fn()])
    .mockReturnValueOnce(['old result', setResult])
    .mockReturnValueOnce([true, setCompleted])
    .mockReturnValueOnce([false, jest.fn()])
  jest.spyOn(React, 'useEffect').mockImplementation(effect => { effect() })

  CommandModal()
  await Promise.resolve()
  events.on.mock.calls[0][1]({ id: 'next.command' })
  expect(setResult).toHaveBeenCalledWith(undefined)
  expect(setCompleted).toHaveBeenCalledWith(false)
  expect(setOpen).toHaveBeenCalledWith(true)
})

test('shows a forced local warning for a submitted command error', async () => {
  const createWarningMessage = jest.fn()
  api.load.mockResolvedValue({
    commands: { executeCommand: jest.fn().mockRejectedValue(new Error('Failed')) },
    messages: { createWarningMessage }
  })
  const setOpen = jest.fn()
  jest.spyOn(React, 'useState')
    .mockReturnValueOnce([{ id: 'test.command' }, jest.fn()])
    .mockReturnValueOnce([true, setOpen])
    .mockReturnValueOnce([[], jest.fn()])
    .mockReturnValueOnce([undefined, jest.fn()])
    .mockReturnValueOnce([undefined, jest.fn()])
    .mockReturnValueOnce([false, jest.fn()])
    .mockReturnValueOnce([false, jest.fn()])
  jest.spyOn(React, 'useEffect').mockImplementation(() => {})

  await CommandModal().props.children.props.onSubmit({ preventDefault: jest.fn() })
  expect(createWarningMessage).toHaveBeenCalledWith({ text: 'test.command: Failed', local: true, force: true })
  expect(setOpen).toHaveBeenCalledWith(false)
})