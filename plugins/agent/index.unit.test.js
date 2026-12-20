jest.mock('bridge', () => ({
  server: { serveString: jest.fn().mockResolvedValue('/agent'), uris: { STYLE_RESET: '/style.css' } },
  widgets: { registerWidget: jest.fn() },
  settings: { registerSetting: jest.fn() },
  commands: { registerCommand: jest.fn() },
  state: { get: jest.fn().mockResolvedValue(undefined), apply: jest.fn() },
  secrets: { get: jest.fn(), set: jest.fn(), delete: jest.fn() },
  events: { emit: jest.fn() }
}))

jest.mock('./lib/models/OpenAIModel', () => class {
  async initialize () {}
})

function makeAgent () {
  jest.resetModules()
  const bridge = require('bridge')
  const commands = {}
  bridge.commands.registerCommand.mockImplementation((name, handler) => { commands[name] = handler })
  return { bridge, commands, agent: require('./index') }
}

test('load the API key from secrets without returning or publishing it', async () => {
  const { bridge, commands, agent } = makeAgent()
  bridge.secrets.get.mockResolvedValue('stored-key')
  bridge.state.get.mockImplementation(async path => path.endsWith('.provider') ? 'openai' : undefined)

  await agent.activate()

  expect(bridge.secrets.get).toHaveBeenCalledWith('apiKey')
  expect(bridge.state.get.mock.calls.map(([path]) => path)).toEqual([
    '_userDefaults.bridge-plugin-agent.settings.provider',
    '_userDefaults.bridge-plugin-agent.settings.model',
    '_userDefaults.bridge-plugin-agent.settings.baseUrl'
  ])
  expect(await commands['agent.getSettings']()).toEqual(expect.objectContaining({ hasKey: true }))
  expect(await commands['agent.getSettings']()).not.toHaveProperty('apiKey')
  expect(JSON.stringify(bridge.state.apply.mock.calls)).not.toContain('stored-key')
})

test('do not use a legacy API key from shared state', async () => {
  const { bridge, commands, agent } = makeAgent()
  bridge.state.get.mockImplementation(async path => {
    if (path === '_userDefaults') return { 'bridge-plugin-agent': { settings: { apiKey: 'legacy-key' } } }
    return undefined
  })
  bridge.secrets.get.mockResolvedValue(undefined)

  await agent.activate()

  expect(await commands['agent.getSettings']()).toEqual(expect.objectContaining({ hasKey: false }))
  expect(bridge.secrets.set).not.toHaveBeenCalled()
  expect(bridge.state.get).not.toHaveBeenCalledWith('_userDefaults')
})

test('write and delete API keys through the secrets API', async () => {
  const { bridge, commands, agent } = makeAgent()
  bridge.secrets.get.mockResolvedValue(undefined)
  await agent.activate()

  await commands['agent.setSettings']({ provider: 'openai', apiKey: 'new-key' })
  expect(bridge.secrets.set).toHaveBeenCalledWith('apiKey', 'new-key')
  expect(JSON.stringify(bridge.state.apply.mock.calls)).not.toContain('new-key')
  expect(await commands['agent.getSettings']()).toEqual(expect.objectContaining({ hasKey: true }))

  await commands['agent.setSettings']({ apiKey: '' })
  expect(bridge.secrets.delete).toHaveBeenCalledWith('apiKey')
  expect(await commands['agent.getSettings']()).toEqual(expect.objectContaining({ hasKey: false }))
})

test('preserve the current key when secure storage rejects an update', async () => {
  const { bridge, commands, agent } = makeAgent()
  bridge.secrets.get.mockResolvedValue('existing-key')
  bridge.secrets.set.mockRejectedValue(new Error('Unavailable'))
  await agent.activate()
  bridge.state.apply.mockClear()

  await expect(commands['agent.setSettings']({ apiKey: 'replacement' })).rejects.toThrow('Unavailable')
  expect(await commands['agent.getSettings']()).toEqual(expect.objectContaining({ hasKey: true }))
  expect(bridge.state.apply).not.toHaveBeenCalled()
})

test('allow settings to load when secure storage is unavailable', async () => {
  const { bridge, commands, agent } = makeAgent()
  bridge.secrets.get.mockRejectedValue(new Error('Unavailable'))

  await agent.activate()

  expect(await commands['agent.getSettings']()).toEqual(expect.objectContaining({
    hasKey: false,
    secretStoreError: 'Secure secret storage is unavailable'
  }))
})

test('wait for secret loading before returning settings', async () => {
  const { bridge, commands, agent } = makeAgent()
  let resolveSecret
  bridge.secrets.get.mockReturnValue(new Promise(resolve => { resolveSecret = resolve }))
  let commandRegistered
  const registered = new Promise(resolve => { commandRegistered = resolve })
  const registerCommand = bridge.commands.registerCommand.getMockImplementation()
  bridge.commands.registerCommand.mockImplementation((name, handler) => {
    registerCommand(name, handler)
    if (name === 'agent.getSettings') commandRegistered()
  })

  const activation = agent.activate()
  await registered
  let returned = false
  const result = commands['agent.getSettings']().then(value => {
    returned = true
    return value
  })
  await Promise.resolve()
  expect(returned).toBe(false)

  resolveSecret('stored-key')
  await activation
  expect(await result).toEqual(expect.objectContaining({ hasKey: true }))
})