const mockCommands = new Map()
const mockEvents = []
const mockAgents = []
const mockBridge = {
  server: { serveString: jest.fn(async () => '/agent'), uris: { STYLE_RESET: '/reset.css' } },
  widgets: { registerWidget: jest.fn() },
  settings: { registerSetting: jest.fn() },
  commands: { registerCommand: jest.fn((name, handler) => mockCommands.set(name, handler)) },
  events: { emit: jest.fn((name, payload) => mockEvents.push({ name, payload })) },
  state: {
    get: jest.fn(async () => ({ 'bridge-plugin-agent': { settings: { provider: 'openai', apiKey: 'key' } } })),
    apply: jest.fn()
  }
}

jest.mock('bridge', () => mockBridge, { virtual: true })
jest.mock('./lib/Server', () => jest.fn().mockImplementation(() => ({ connect: jest.fn() })))
jest.mock('./lib/tools', () => jest.fn())
jest.mock('./lib/Session', () => jest.fn().mockImplementation(() => {
  const agent = {
    addClient: jest.fn(),
    setModel: jest.fn(),
    terminate: jest.fn(),
    query: jest.fn(async (query, callback) => {
      const approved = await callback(null, { interactive: true, type: 'confirm', text: 'Allow?' })
      callback(null, { text: approved ? 'Allowed' : 'Denied' })
    })
  }
  mockAgents.push(agent)
  return agent
}))
jest.mock('./lib/models/OpenAIModel', () => jest.fn().mockImplementation(() => ({ initialize: jest.fn(), listModels: jest.fn() })))
jest.mock('@modelcontextprotocol/sdk/inMemory.js', () => ({ InMemoryTransport: { createLinkedPair: () => [{}, {}] } }))

const plugin = require('./index')
const flush = () => new Promise(resolve => setImmediate(resolve))

test('isolates session requests and retains approvals until answered', async () => {
  await plugin.activate()
  const first = await mockCommands.get('agent.createSession')()
  const second = await mockCommands.get('agent.createSession')()
  expect(mockAgents).toHaveLength(2)
  expect(mockAgents[0].setModel.mock.calls[0][0]).not.toBe(mockAgents[1].setModel.mock.calls[0][0])

  const query = mockCommands.get('agent.query')
  expect(query({ sessionId: first.id, requestId: 'request-1', text: 'Do something' })).toEqual({ sessionId: first.id, requestId: 'request-1' })
  await flush()
  const pending = mockCommands.get('agent.getSession')(first.id)
  expect(pending.busy).toBe(true)
  expect(pending.messages.map(message => message.type)).toEqual(['user', 'confirm'])
  expect(mockCommands.get('agent.getSession')(second.id).messages).toEqual([])
  expect(() => query({ sessionId: first.id, text: 'Another request' })).toThrow('already in progress')

  mockCommands.get('agent.respond')(first.id, pending.messages[1].id, false)
  await flush()
  const completed = mockCommands.get('agent.getSession')(first.id)
  expect(completed.busy).toBe(false)
  expect(completed.messages[1].approved).toBe(false)
  expect(completed.messages[2]).toMatchObject({ text: 'Denied', requestId: 'request-1' })
  expect(mockEvents).toContainEqual({ name: 'agent.requestComplete', payload: { sessionId: first.id, requestId: 'request-1' } })

  const originalModel = mockAgents[0].setModel.mock.calls[0][0]
  await mockCommands.get('agent.setSettings')({ model: 'new-model' })
  await mockCommands.get('agent.createSession')()
  const newModel = mockAgents[2].setModel.mock.calls[0][0]
  expect(mockAgents[0].setModel).toHaveBeenCalledTimes(1)
  expect(newModel).not.toBe(originalModel)
  expect(newModel.initialize).toHaveBeenCalledWith(expect.objectContaining({ model: 'new-model' }))
  await plugin.deactivate()
})