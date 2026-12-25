jest.mock('bridge', () => ({
  client: { getAllConnections: jest.fn(), getSelection: jest.fn() },
  commands: { registerCommand: jest.fn(), executeCommand: jest.fn() },
  events: { on: jest.fn() },
  items: { getItem: jest.fn(), createItem: jest.fn(), playItem: jest.fn(), deleteItems: jest.fn() },
  state: { get: jest.fn(), getLocalState: jest.fn(() => ({})) },
  types: { getType: jest.fn(), registerType: jest.fn() },
  variables: { getAllVariables: jest.fn() }
}))
jest.mock('./commands', () => ({
  getServer: jest.fn(),
  isServerActive: jest.fn(),
  listServersInGroup: jest.fn(),
  sendCommand: jest.fn()
}))
jest.mock('./Caspar', () => ({ mode: { COMPATIBILITY: 'compatibility' } }))

const bridge = require('bridge')
const commands = require('./commands')
const AMCP = require('./AMCP')
const types = require('./types')
const manifest = require('../package.json')
const Validator = require('../../../lib/Validator')
const DIController = require('../../../shared/DIController')
require('../../../api/items')
require('../../../api/types')
require('../../../lib/api/SItems')
require('./handlers')

const registration = bridge.commands.registerCommand.mock.calls.find(([id]) => id === 'caspar.loadSelected')
const loadSelected = registration[1]
const onItemPlay = bridge.events.on.mock.calls.find(([event]) => event === 'item.play')[1]
const onItemEnd = bridge.events.on.mock.calls.find(([event]) => event === 'item.end')[1]

beforeEach(() => {
  jest.clearAllMocks()
  bridge.client.getAllConnections.mockResolvedValue([
    { id: 'other-client', instanceId: 'socket-two' },
    { id: 'selected-client', instanceId: 'socket-one' }
  ])
  bridge.client.getSelection.mockResolvedValue(['media', 'other', 'disabled'])
  bridge.items.getItem.mockImplementation(async id => ({
    id,
    type: id === 'other' ? 'bridge.other' : 'bridge.caspar.media',
    data: { disabled: id === 'disabled', delay: 500, onPlay: 1, onEnd: 2, inPoint: 1000, outPoint: 3000, caspar: { server: 'group:0', channel: 1, layer: 10, target: 'clip' } }
  }))
  bridge.types.getType.mockResolvedValue({ properties: {} })
  bridge.variables.getAllVariables.mockResolvedValue({})
  bridge.items.createItem.mockResolvedValue('temporary')
  bridge.items.playItem.mockImplementation(async () => {
    const data = bridge.items.createItem.mock.calls.at(-1)[1]
    await onItemPlay({ id: 'temporary', type: 'bridge.caspar.loadFg', data })
    await new Promise(resolve => setImmediate(resolve))
  })
  bridge.items.deleteItems.mockResolvedValue(undefined)
  bridge.commands.executeCommand.mockResolvedValue(undefined)
  commands.listServersInGroup.mockResolvedValue([{ id: 'server-one' }, { id: 'server-two' }])
  commands.isServerActive.mockResolvedValue(true)
  commands.getServer.mockReturnValue({ channels: [{ id: 1, frameRate: 25 }] })
  commands.sendCommand.mockResolvedValue(undefined)
})

test('registers a valid F3 shortcut and a context-aware command', () => {
  expect(registration[2]).toEqual({ withContext: true })
  expect(Validator.getPluginValidator()(manifest)).toBe(true)
  expect(manifest.contributes.shortcuts).toContainEqual({
    id: 'bridge.caspar.loadSelected',
    action: 'command:caspar.loadSelected',
    description: 'Load selected Caspar media',
    trigger: ['F3']
  })
})

test('registers a valid hidden load type inheriting Caspar media', () => {
  types.init('/caspar')
  const specification = bridge.types.registerType.mock.calls
    .map(([type]) => type)
    .find(type => type.id === 'bridge.caspar.loadFg')

  expect(specification).toEqual({ id: 'bridge.caspar.loadFg', inherits: 'bridge.caspar.media' })
  expect(Validator.getTypeValidator()(specification)).toBe(true)
})

test('registers a background load type and a hidden legacy alias', () => {
  types.init('/caspar')
  const specifications = bridge.types.registerType.mock.calls.map(([type]) => type)
  const background = specifications.find(type => type.id === 'bridge.caspar.loadBg')
  const legacy = specifications.find(type => type.id === 'bridge.caspar.load')

  expect(background).toMatchObject({ name: 'Load', inherits: 'bridge.caspar.media' })
  expect(legacy).toMatchObject({ inherits: 'bridge.caspar.loadBg' })
  expect(legacy.name).toBeUndefined()
  expect(Validator.getTypeValidator()(background)).toBe(true)
  expect(Validator.getTypeValidator()(legacy)).toBe(true)

  const registeredTypes = Object.fromEntries(specifications.map(type => [type.id, type]))
  const rendered = DIController.main.instantiate('Types', { State: {}, Events: {}, Commands: {} }).renderType(legacy.id, registeredTypes)
  expect(rendered.ancestors).toContain('bridge.caspar.media')
  expect(rendered.properties['caspar.auto'].default).toBe(false)
  expect(rendered.properties.name.default).toBe('Load')
})

test.each(['bridge.caspar.load', 'bridge.caspar.loadBg'])(
  'plays %s using LOADBG', async type => {
    await onItemPlay({
      type,
      data: { caspar: { server: 'server-one', channel: 1, target: 'clip', auto: true } }
    })
    await new Promise(resolve => setImmediate(resolve))

    expect(commands.sendCommand).toHaveBeenCalledWith('server-one', 'loadbg', 'clip', undefined, undefined, undefined, undefined, true, expect.objectContaining({ channel: 1 }))
  }
)

test('plays a Caspar media load item using foreground LOAD', async () => {
  await onItemPlay({
    type: 'bridge.caspar.loadFg',
    data: { caspar: { server: 'server-one', channel: 1, target: 'clip' } }
  })
  await new Promise(resolve => setImmediate(resolve))

  expect(commands.sendCommand).toHaveBeenCalledWith('server-one', 'load', 'clip', undefined, undefined, undefined, undefined, undefined, expect.objectContaining({ channel: 1 }))
})

test('loads enabled Caspar media from the invoking client on each group server', async () => {
  await loadSelected({ caller: { type: 'client', instanceId: 'socket-one' } })

  expect(bridge.client.getSelection).toHaveBeenCalledWith('selected-client')
  expect(bridge.items.createItem).toHaveBeenCalledTimes(1)
  expect(bridge.items.createItem).toHaveBeenCalledWith('bridge.caspar.loadFg', {
    caspar: { server: 'group:0', channel: 1, layer: 10, target: 'clip' },
    inPoint: 1000,
    outPoint: 3000,
    delay: 0,
    onPlay: 0,
    onEnd: 0
  })
  expect(bridge.items.playItem).toHaveBeenCalledWith('temporary', { immediate: true })
  expect(bridge.commands.executeCommand).toHaveBeenCalledWith('scheduler.abort', 'end:temporary')
  expect(bridge.items.deleteItems).toHaveBeenCalledWith(['temporary'])
  expect(bridge.commands.executeCommand.mock.invocationCallOrder[0]).toBeLessThan(bridge.items.deleteItems.mock.invocationCallOrder[0])
  expect(commands.sendCommand).toHaveBeenCalledTimes(2)
  expect(commands.sendCommand).toHaveBeenCalledWith('server-one', 'load', 'clip', undefined, 25, 50, undefined, undefined, expect.objectContaining({ channel: 1, layer: 10 }))
  expect(commands.sendCommand).toHaveBeenCalledWith('server-two', 'load', 'clip', undefined, 25, 50, undefined, undefined, expect.objectContaining({ channel: 1, layer: 10 }))
})

test('loads items whose type inherits from Caspar media', async () => {
  bridge.client.getSelection.mockResolvedValue(['derived'])
  bridge.items.getItem.mockResolvedValue({
    type: 'plugin.derived-media',
    data: { caspar: { server: 'server-one', channel: 1, target: 'clip' } }
  })
  bridge.types.getType.mockResolvedValue({ ancestors: ['bridge.caspar.media'], properties: {} })
  commands.listServersInGroup.mockResolvedValue([])

  await loadSelected({ caller: { type: 'client', instanceId: 'socket-one' } })

  expect(commands.sendCommand).toHaveBeenCalledWith('server-one', 'load', 'clip', undefined, undefined, undefined, undefined, undefined, expect.objectContaining({ channel: 1 }))
})

test('passes media variables to the play pipeline and skips inactive servers', async () => {
  const item = { type: 'bridge.caspar.media', data: { caspar: { server: 'group:0', channel: 1, target: '$(clip)' } } }
  bridge.client.getSelection.mockResolvedValue(['media'])
  bridge.items.getItem.mockResolvedValue(item)
  bridge.variables.getAllVariables.mockResolvedValue({ clip: 'resolved-clip' })
  bridge.items.playItem.mockImplementationOnce(async () => {
    const data = JSON.parse(JSON.stringify(bridge.items.createItem.mock.calls[0][1]))
    data.caspar.target = 'resolved-clip'
    await onItemPlay({ id: 'temporary', type: 'bridge.caspar.loadFg', data })
    await new Promise(resolve => setImmediate(resolve))
  })
  commands.isServerActive.mockImplementation(async serverId => serverId !== 'server-two')
  commands.sendCommand.mockImplementation(async (serverId, command, ...args) => AMCP[command](...args))

  await loadSelected({ caller: { type: 'client', instanceId: 'socket-one' } })

  expect(item.data.caspar.target).toBe('$(clip)')
  expect(bridge.items.createItem.mock.calls[0][1].caspar.target).toBe('$(clip)')
  expect(commands.sendCommand).toHaveBeenCalledTimes(1)
  await expect(commands.sendCommand.mock.results[0].value).resolves.toMatch(/^LOAD 1 "resolved-clip"/)
})

test('cleans up the temporary item even when playback fails', async () => {
  bridge.client.getSelection.mockResolvedValue(['media'])
  bridge.items.playItem.mockRejectedValueOnce(new Error('play failed'))
  bridge.commands.executeCommand.mockRejectedValueOnce(new Error('abort failed'))

  await loadSelected({ caller: { type: 'client', instanceId: 'socket-one' } })

  expect(bridge.commands.executeCommand).toHaveBeenCalledWith('scheduler.abort', 'end:temporary')
  expect(bridge.items.deleteItems).toHaveBeenCalledWith(['temporary'])
})

test('does not reschedule an end event for a temporary load item', async () => {
  await onItemEnd({ id: 'temporary', type: 'bridge.caspar.loadFg', data: { caspar: { loop: true } } })

  expect(bridge.items.getItem).not.toHaveBeenCalled()
})

test('plays and removes a populated temporary item before its load event is handled', async () => {
  const source = {
    id: 'media',
    type: 'bridge.caspar.media',
    data: {
      inPoint: 1000,
      outPoint: 3000,
      onPlay: 1,
      onEnd: 2,
      caspar: { server: 'group:0', channel: 1, target: '$(clip)' }
    }
  }
  const items = { media: source }
  const scheduled = new Map()
  const emitted = []
  const serverCommands = {
    registerAsyncCommand: jest.fn(),
    executeCommand: jest.fn((command, unused, id, ...args) => {
      if (command === 'scheduler.delay') scheduled.set(id, args)
      if (command === 'scheduler.abort') scheduled.delete(id)
    })
  }
  const serverItems = DIController.main.instantiate('SItems', {
    SCommands: serverCommands,
    SMessages: { createWarningMessage: jest.fn() },
    SEvents: { emit: (event, item) => emitted.push([event, item]) },
    SState: { getState: jest.fn(), applyState: set => Object.assign(items[Object.keys(set.items)[0]], Object.values(set.items)[0]) },
    Workspace: { state: { data: { items } } }
  })
  const clientCommands = {
    executeCommand: jest.fn(async (command, ...args) => {
      if (command === 'items.getItem') return items[args[0]]
      if (command === 'items.playItem') return serverItems.playItem(...args)
      if (command === 'items.deleteItems') {
        for (const id of args[0]) delete items[id]
      }
      if (command === 'scheduler.abort') scheduled.delete(args[0])
    })
  }
  const type = {
    id: 'bridge.caspar.loadFg',
    properties: { 'caspar.target': { allowsVariables: true } }
  }
  const realItems = DIController.main.instantiate('Items', {
    Commands: clientCommands,
    Events: { intercept: jest.fn(), emit: jest.fn(), hasRemoteHandler: () => false },
    State: {
      getLocalState: () => ({ items }),
      apply: set => Object.assign(items, set.items)
    },
    Types: { getType: async () => type },
    Variables: {
      getAllVariables: async () => ({ clip: 'resolved-clip' }),
      substituteInString: (value, variables) => value.replace('$(clip)', variables.clip)
    },
    Client: {}
  })
  bridge.client.getSelection.mockResolvedValue(['media'])
  bridge.items.getItem.mockImplementation(id => realItems.getItem(id))
  bridge.items.createItem.mockImplementation((...args) => realItems.createItem(...args))
  bridge.items.playItem.mockImplementation((...args) => realItems.playItem(...args))
  bridge.items.deleteItems.mockImplementation((...args) => realItems.deleteItems(...args))
  bridge.commands.executeCommand.mockImplementation((...args) => clientCommands.executeCommand(...args))

  await loadSelected({ caller: { type: 'client', instanceId: 'socket-one' } })

  expect(Object.keys(items)).toEqual(['media'])
  expect(scheduled.size).toBe(0)
  const playedItem = emitted.find(([event]) => event === 'item.play')[1]
  expect(playedItem.data).toMatchObject({ onPlay: 0, onEnd: 0, caspar: { target: 'resolved-clip' } })
  expect(source.data.caspar.target).toBe('$(clip)')

  await onItemPlay(playedItem)
  await new Promise(resolve => setImmediate(resolve))
  expect(commands.sendCommand).toHaveBeenCalledWith('server-one', 'load', 'resolved-clip', undefined, 25, 50, undefined, undefined, expect.any(Object))
})

test('does not load when the client cannot be identified or Caspar is not live', async () => {
  await loadSelected({})
  await loadSelected({ caller: { type: 'plugin', instanceId: 'socket-one' } })
  bridge.client.getAllConnections.mockResolvedValueOnce([])
  await loadSelected({ caller: { type: 'client', instanceId: 'socket-one' } })
  bridge.state.get.mockResolvedValueOnce(false)
  await loadSelected({ caller: { type: 'client', instanceId: 'socket-one' } })

  expect(commands.sendCommand).not.toHaveBeenCalled()
})

test('does not guess when more than one client matches the socket', async () => {
  bridge.client.getAllConnections.mockResolvedValue([
    { id: 'first', instanceId: 'socket-one' },
    { id: 'second', instanceId: 'socket-one' }
  ])

  await loadSelected({ caller: { type: 'client', instanceId: 'socket-one' } })

  expect(bridge.client.getSelection).not.toHaveBeenCalled()
  expect(commands.sendCommand).not.toHaveBeenCalled()
})