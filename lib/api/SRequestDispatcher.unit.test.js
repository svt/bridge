require('./SAuth')
require('./SCommands')
require('./SRequestDispatcher')
require('./SSecrets')
require('./SEvents')

const DIController = require('../../shared/DIController')

function makeDispatcher () {
  const commands = DIController.main.instantiate('SCommands', { Workspace: {} })
  const auth = DIController.main.instantiate('SAuth', { Workspace: {}, SCommands: commands })
  const store = {
    get: jest.fn().mockResolvedValue('secret-value'),
    set: jest.fn(),
    delete: jest.fn()
  }
  const scope = { SCommands: commands, SecretStore: store }
  DIController.main.instantiate('SSecrets', scope)
  const dispatcher = DIController.main.instantiate('SRequestDispatcher', { SAuth: auth, SCommands: commands })
  return { dispatcher, commands, store }
}

test('authorize and dispatch secret commands with trusted context', async () => {
  const { dispatcher, store } = makeDispatcher()
  const replies = []
  const context = {
    callerId: 'worker-id',
    principal: { type: 'plugin', name: 'plugin-a' },
    reply: (...args) => replies.push(args)
  }

  await dispatcher.dispatch({ command: 'secrets.get', args: ['transaction', 'token'], context })

  expect(store.get).toHaveBeenCalledWith('plugin-a', 'token')
  expect(replies).toEqual([['transaction', 'secret-value']])
})

test('dispatch async handlers without waiting for their result', async () => {
  const { dispatcher, store } = makeDispatcher()
  let resolveSecret
  store.get.mockReturnValue(new Promise(resolve => { resolveSecret = resolve }))
  const replies = []

  await dispatcher.dispatch({
    command: 'secrets.get',
    args: ['transaction', 'token'],
    context: {
      callerId: 'worker-id',
      principal: { type: 'plugin', name: 'plugin-a' },
      reply: (...args) => replies.push(args)
    }
  })

  expect(replies).toEqual([])
  resolveSecret('secret-value')
  await new Promise(resolve => setImmediate(resolve))
  expect(replies).toEqual([['transaction', 'secret-value']])
})

test('reject browser secret access and reply with the policy error', async () => {
  const { dispatcher, store } = makeDispatcher()
  const replies = []

  await dispatcher.dispatch({
    command: 'secrets.get',
    args: ['transaction', 'token'],
    context: {
      callerId: 'socket-id',
      principal: { type: 'client', id: 'socket-id' },
      reply: (...args) => replies.push(args)
    }
  })

  expect(store.get).not.toHaveBeenCalled()
  expect(replies[0][0]).toBe('transaction')
  expect(replies[0][2].message).toBe('Unauthorized')
})

test('register callback commands with host-owned response routing', async () => {
  const { dispatcher, commands } = makeDispatcher()
  const replies = []
  const context = {
    callerId: 'plugin-owner',
    principal: { type: 'plugin', name: 'plugin-a' },
    reply: (...args) => replies.push(args)
  }

  await dispatcher.dispatch({
    command: 'commands.registerCommand',
    args: ['plugin.callback', { exposed: true }],
    context
  })
  commands.executeCommand('plugin.callback', 'result')

  expect(commands.getCommandOwner('plugin.callback')).toBe('plugin-owner')
  expect(replies).toEqual([['plugin.callback', 'result']])
})

test('register a callback before processing its event subscription', async () => {
  const { dispatcher, commands } = makeDispatcher()
  DIController.main.instantiate('SEvents', { SCommands: commands })
  const replies = []
  const context = {
    callerId: 'socket-id',
    principal: { type: 'client', id: 'socket-id' },
    reply: (...args) => replies.push(args)
  }

  const registration = dispatcher.dispatch({ command: 'commands.registerCommand', args: ['event.callback'], context })
  const subscription = dispatcher.dispatch({
    command: 'events.triggerCommand',
    args: ['transaction', 'state.change', 'event.callback'],
    context
  })
  await Promise.all([registration, subscription])
  await new Promise(resolve => setImmediate(resolve))

  expect(replies).toHaveLength(1)
  expect(replies[0][0]).toBe('transaction')
  expect(replies[0][1]).toEqual(expect.any(String))
  expect(replies[0][2]).toBeUndefined()
})