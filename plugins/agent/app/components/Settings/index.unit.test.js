jest.mock('bridge', () => ({ commands: { executeCommand: jest.fn() } }))
jest.mock('./style.css', () => ({}))

const React = require('react')
const bridge = require('bridge')
const { Settings } = require('./index')

function renderSettings (overrides = {}) {
  const setters = []
  jest.spyOn(React, 'useState').mockImplementation(initial => {
    const setter = jest.fn()
    setters.push(setter)
    if (initial && !Array.isArray(initial) && typeof initial === 'object') {
      return [{ ...initial, ...overrides }, setter]
    }
    if (Array.isArray(initial)) return [[{ id: 'model-a' }], setter]
    return [initial, setter]
  })
  jest.spyOn(React, 'useEffect').mockImplementation(() => {})
  return { tree: Settings(), setters }
}

function findElements (node, type) {
  if (Array.isArray(node)) return node.flatMap(child => findElements(child, type))
  if (!node || typeof node !== 'object') return []
  return [
    ...(node.type === type ? [node] : []),
    ...findElements(node.props?.children, type)
  ]
}

beforeEach(() => {
  bridge.commands.executeCommand.mockReset().mockResolvedValue()
})

afterEach(() => jest.restoreAllMocks())

test('changing the model does not resend or clear the stored key', () => {
  const { tree } = renderSettings({ hasExistingKey: true })
  const selects = findElements(tree, 'select')
  selects[1].props.onChange({ target: { value: 'model-a' } })

  expect(bridge.commands.executeCommand).toHaveBeenCalledWith('agent.setSettings', {
    provider: 'openai', model: 'model-a', baseUrl: ''
  })
})

test('save only a newly entered key and keep it masked', async () => {
  const { tree } = renderSettings({ apiKey: 'new-key', hasExistingKey: true })
  const input = findElements(tree, 'input').find(element => element.props.type === 'password')
  await input.props.onBlur()

  expect(bridge.commands.executeCommand).toHaveBeenCalledWith('agent.setSettings', {
    provider: 'openai', model: '', baseUrl: '', apiKey: 'new-key'
  })
})

test('do not erase an existing key on blur', async () => {
  const { tree } = renderSettings({ hasExistingKey: true })
  const input = findElements(tree, 'input').find(element => element.props.type === 'password')
  await input.props.onBlur()
  expect(bridge.commands.executeCommand).not.toHaveBeenCalled()
})

test('clear a stored key only through the explicit command', () => {
  const { tree } = renderSettings({ hasExistingKey: true })
  const button = findElements(tree, 'button').find(element => element.props.children === 'Clear API key')
  button.props.onClick()

  expect(bridge.commands.executeCommand).toHaveBeenCalledWith('agent.setSettings', {
    provider: 'openai', model: '', baseUrl: '', apiKey: ''
  })
})

test('disable clearing a stored key while a replacement is being entered', () => {
  const { tree } = renderSettings({ hasExistingKey: true, apiKey: 'replacement' })
  const button = findElements(tree, 'button').find(element => element.props.children === 'Clear API key')
  expect(button.props.disabled).toBe(true)
})

test('surface errors when secure storage rejects the key', async () => {
  bridge.commands.executeCommand.mockRejectedValue(new Error('Unavailable'))
  const { tree, setters } = renderSettings({ apiKey: 'new-key' })
  const input = findElements(tree, 'input').find(element => element.props.type === 'password')
  await input.props.onBlur()
  expect(setters[3]).toHaveBeenCalledWith('Unable to save agent settings')
})