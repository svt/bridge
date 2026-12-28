jest.mock('worker_threads', () => ({ Worker: jest.fn() }))

require('../api/SAuth')
require('../api/SCommands')
require('../api/SRequestDispatcher')
require('../api/SEvents')
require('../api/SSecrets')
require('../../api/commands')
require('../../api/events')

const { EventEmitter } = require('events')
const { Worker } = require('worker_threads')
const DIController = require('../../shared/DIController')
const context = require('./context')

function makeWorkspace () {
  const commands = DIController.main.instantiate('SCommands', { Workspace: {} })
  const auth = DIController.main.instantiate('SAuth', { Workspace: {}, SCommands: commands })
  const requestDispatcher = DIController.main.instantiate('SRequestDispatcher', { SAuth: auth, SCommands: commands })
  const store = {
    get: jest.fn(async (owner, name) => `${owner}:${name}`),
    set: jest.fn(),
    delete: jest.fn()
  }
  DIController.main.instantiate('SSecrets', { SCommands: commands, SecretStore: store })
  const events = DIController.main.instantiate('SEvents', { SCommands: commands })
  return { workspace: { api: { auth, commands, events, requestDispatcher } }, commands, events, store }
}

function startPlugin (workspace, name) {
  const worker = new EventEmitter()
  worker.postMessage = jest.fn()
  Worker.mockImplementationOnce(() => worker)
  const plugin = context.factory(workspace, { name })
  plugin.activate()
  return { worker, plugin }
}

async function send (worker, message) {
  worker.emit('message', message)
  await new Promise(resolve => setImmediate(resolve))
}

test('route secret requests using the host-created plugin identity', async () => {
  const { workspace, store } = makeWorkspace()
  const { worker } = startPlugin(workspace, 'plugin-a')

  await send(worker, {
    command: 'secrets.get',
    args: ['transaction', 'api-key'],
    headers: { caller: { type: 'plugin', name: 'plugin-b' } }
  })

  expect(store.get).toHaveBeenCalledWith('plugin-a', 'api-key')
  expect(worker.postMessage).toHaveBeenCalledWith({ command: 'transaction', args: ['plugin-a:api-key'] })
})

test('create caller identity from the plugin worker rather than message headers', async () => {
  const { workspace, commands } = makeWorkspace()
  const { worker, plugin } = startPlugin(workspace, 'plugin-a')
  const handler = jest.fn()
  commands.registerAsyncCommand('test.caller', handler, undefined, { withContext: true })

  await send(worker, {
    command: 'test.caller',
    args: ['transaction'],
    headers: { caller: { instanceId: 'other', type: 'plugin', name: 'plugin-b' } }
  })

  expect(handler).toHaveBeenCalledWith(expect.objectContaining({
    caller: { instanceId: plugin.id, type: 'plugin', name: 'plugin-a' }
  }))
})

test('return policy errors only to the requesting worker', async () => {
  const { workspace, store } = makeWorkspace()
  const { worker } = startPlugin(workspace, 'plugin-a')

  await send(worker, { command: 'secrets.get', args: ['transaction', ''] })

  expect(worker.postMessage).toHaveBeenCalledWith({
    command: 'transaction',
    args: [undefined, expect.objectContaining({ message: 'Unauthorized' })]
  })
  expect(store.get).not.toHaveBeenCalled()
})

test('do not route secret replies to another caller or remove its command', async () => {
  const { workspace, commands } = makeWorkspace()
  const { worker } = startPlugin(workspace, 'plugin-a')
  const otherCaller = jest.fn()
  commands.registerCommand('other-transaction', otherCaller, undefined, 'other-owner')

  await send(worker, { command: 'secrets.get', args: ['other-transaction', 'api-key'] })

  expect(worker.postMessage).toHaveBeenCalledWith({ command: 'other-transaction', args: ['plugin-a:api-key'] })
  expect(otherCaller).not.toHaveBeenCalled()
  expect(commands.hasCommand('other-transaction')).toBe(true)
})

test('keep concurrent plugin requests in their own namespaces', async () => {
  const { workspace, store } = makeWorkspace()
  const first = startPlugin(workspace, 'plugin-a')
  const second = startPlugin(workspace, 'plugin-b')
  const release = {}
  store.get.mockImplementation((owner, name) => new Promise(resolve => {
    release[owner] = () => resolve(`${owner}:${name}`)
  }))

  first.worker.emit('message', { command: 'secrets.get', args: ['transaction', 'api-key'] })
  second.worker.emit('message', { command: 'secrets.get', args: ['transaction', 'api-key'] })
  await new Promise(resolve => setImmediate(resolve))
  release['plugin-b']()
  release['plugin-a']()
  await new Promise(resolve => setImmediate(resolve))

  expect(first.worker.postMessage).toHaveBeenCalledWith({ command: 'transaction', args: ['plugin-a:api-key'] })
  expect(second.worker.postMessage).toHaveBeenCalledWith({ command: 'transaction', args: ['plugin-b:api-key'] })
})

test('complete secret requests through the regular client command API', async () => {
  const { workspace, commands } = makeWorkspace()
  const { worker } = startPlugin(workspace, 'plugin-a')
  const handlers = []
  const transport = {
    onMessage: handler => handlers.push(handler),
    send: jest.fn(message => worker.emit('message', message))
  }
  worker.postMessage.mockImplementation(message => handlers.forEach(handler => handler(message)))
  const client = DIController.main.instantiate('Commands', { Transport: transport })

  await expect(client.executeCommand('secrets.get', 'api-key')).resolves.toBe('plugin-a:api-key')
  await expect(client.executeCommand('secrets.get', '')).rejects.toThrow('Unauthorized')
  await new Promise(resolve => setImmediate(resolve))

  const transactions = transport.send.mock.calls
    .map(([message]) => message)
    .filter(message => message.command === 'commands.registerCommand')
    .map(message => message.args[0])
  expect(transactions).toHaveLength(2)
  for (const transaction of transactions) {
    expect(commands.hasCommand(transaction)).toBe(false)
  }
})

test('deliver opt-in context to plugin commands without changing their arguments or replies', async () => {
  const { workspace, commands } = makeWorkspace()
  const { worker } = startPlugin(workspace, 'plugin-a')
  const handlers = []
  const transport = {
    onMessage: handler => handlers.push(handler),
    send: message => worker.emit('message', message)
  }
  worker.postMessage.mockImplementation(message => handlers.forEach(handler => handler(message)))
  const pluginCommands = DIController.main.instantiate('Commands', { Transport: transport })
  const handler = jest.fn(async (request, value) => `${request.caller?.id || 'internal'}:${value}`)
  pluginCommands.registerCommand('plugin.context', handler, { withContext: true })
  await new Promise(resolve => setImmediate(resolve))

  const replies = []
  commands.registerCommand('transaction-one', (...args) => replies.push(args))
  commands.registerCommand('transaction-two', (...args) => replies.push(args))
  await workspace.api.requestDispatcher.dispatch({
    command: 'plugin.context',
    args: ['transaction-one', 'first'],
    context: { caller: { instanceId: 'socket-one', type: 'client', id: 'socket-one' } }
  })
  commands.executeCommand('plugin.context', 'transaction-two', 'second')
  await new Promise(resolve => setImmediate(resolve))

  expect(handler).toHaveBeenNthCalledWith(1, { caller: { instanceId: 'socket-one', type: 'client', id: 'socket-one' } }, 'first')
  expect(handler).toHaveBeenNthCalledWith(2, {}, 'second')
  expect(replies).toEqual([['socket-one:first'], ['internal:second']])
})

test('keep contexts separate for concurrent and non-returning plugin commands', async () => {
  const { workspace } = makeWorkspace()
  const { worker } = startPlugin(workspace, 'plugin-a')
  const handlers = []
  const transport = {
    onMessage: handler => handlers.push(handler),
    send: message => worker.emit('message', message)
  }
  worker.postMessage.mockImplementation(message => handlers.forEach(handler => handler(message)))
  const pluginCommands = DIController.main.instantiate('Commands', { Transport: transport })
  const calls = []
  const release = []
  pluginCommands.registerCommand('plugin.context.concurrent', async (request, value) => {
    await new Promise(resolve => { release.push(resolve) })
    calls.push([request, value])
  }, { withContext: true })
  const nonReturning = jest.fn()
  pluginCommands.registerCommand('plugin.context.fire', nonReturning, { withContext: true }, false)
  await new Promise(resolve => setImmediate(resolve))

  const first = { caller: { instanceId: 'first', type: 'client', id: 'socket-one' } }
  const second = { caller: { instanceId: 'second', type: 'plugin', name: 'plugin-b' } }
  await workspace.api.requestDispatcher.dispatch({ command: 'plugin.context.concurrent', args: ['transaction-one', 'one'], context: first })
  await workspace.api.requestDispatcher.dispatch({ command: 'plugin.context.concurrent', args: ['transaction-two', 'two'], context: second })
  await workspace.api.requestDispatcher.dispatch({ command: 'plugin.context.fire', args: ['value'], context: second })
  release[1]()
  release[0]()
  await new Promise(resolve => setImmediate(resolve))

  expect(calls).toEqual([[second, 'two'], [first, 'one']])
  expect(nonReturning).toHaveBeenCalledWith(second, 'value')
})

test('preserve normal event subscriptions through the command policy', async () => {
  const { workspace, events } = makeWorkspace()
  const { worker } = startPlugin(workspace, 'plugin-a')
  const handlers = []
  const transport = {
    onMessage: handler => handlers.push(handler),
    send: message => worker.emit('message', message)
  }
  worker.postMessage.mockImplementation(message => handlers.forEach(handler => handler(message)))
  const clientCommands = DIController.main.instantiate('Commands', { Transport: transport })
  const clientEvents = DIController.main.instantiate('Events', { Commands: clientCommands })
  const listener = jest.fn()

  await clientEvents.on('item.change', listener)
  events.emit('item.change', { id: 'item-a' })
  await new Promise(resolve => setImmediate(resolve))

  expect(listener).toHaveBeenCalledWith({ id: 'item-a' })
  clientEvents.off('item.change', listener)
})

test('remove plugin event handlers when its worker exits', () => {
  const { workspace, events } = makeWorkspace()
  const { worker, plugin } = startPlugin(workspace, 'plugin-a')
  const pluginListener = jest.fn()
  const otherListener = jest.fn()

  events.on('state.change', pluginListener, plugin.id)
  events.on('state.change', otherListener, 'other-plugin')
  worker.emit('exit', 0)
  events.emit('state.change')

  expect(pluginListener).not.toHaveBeenCalled()
  expect(otherListener).toHaveBeenCalledTimes(1)
})

test('deny command replacement and indirect secret execution through policy', async () => {
  const { workspace, commands, store } = makeWorkspace()
  const { worker } = startPlugin(workspace, 'plugin-a')

  await send(worker, { command: 'commands.removeCommand', args: ['secrets.get'] })
  await send(worker, { command: 'events.triggerCommand', args: ['transaction', 'event', 'secrets.get'] })

  expect(commands.hasCommand('secrets.get')).toBe(true)
  expect(worker.postMessage).toHaveBeenCalledWith(expect.objectContaining({ error: expect.objectContaining({ message: 'Unauthorized' }) }))
  expect(worker.postMessage).toHaveBeenCalledWith({
    command: 'transaction',
    args: [undefined, expect.objectContaining({ message: 'Unauthorized' })]
  })
  expect(store.get).not.toHaveBeenCalled()
})