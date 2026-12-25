// SPDX-FileCopyrightText: 2025 Axel Boberg
//
// SPDX-License-Identifier: MIT

require('./SCommands')
require('../workspace/Workspace')

const DIController = require('../../shared/DIController')

let commands

beforeAll(() => {
  const workspace = DIController.main.instantiate('Workspace', {
    WorkspaceSockets: {},
    WorkspaceCrypto: {},
    WindowStore: {}
  })

  commands = DIController.main.instantiate('SCommands', {
    Workspace: workspace
  })
})

test('register a non returning command', () => {
  function handler () {}

  expect(commands.hasCommand('non-returning-command')).toEqual(false)
  commands.registerCommand('non-returning-command', handler)
  expect(commands.hasCommand('non-returning-command')).toEqual(true)
})

test('register and execute an async command', async () => {
  function handler () {
    return 'this-is-an-async-response'
  }
  commands.registerAsyncCommand('async-command', handler)

  function transaction (res) {
    expect(res).toEqual('this-is-an-async-response')
  }

  commands.registerCommand('transaction', transaction)
  commands.executeCommand('async-command', 'transaction')
})

test('expose metadata and execute an async command', async () => {
  const metadata = {
    label: 'Async command',
    description: 'Returns its argument',
    args: { type: 'array', minItems: 1, maxItems: 1 },
    exposed: true
  }
  commands.registerAsyncCommand('exposed-async-command', async value => value, metadata)

  expect(commands.listCommands()).toContainEqual({
    id: 'exposed-async-command',
    label: metadata.label,
    description: metadata.description,
    args: metadata.args
  })
  expect(commands.listCommands().map(command => command.id)).not.toContain('async-command')

  const result = await new Promise(resolve => {
    commands.registerCommand('exposed-async-transaction', resolve)
    commands.executeCommand('exposed-async-command', 'exposed-async-transaction', 'result')
  })
  expect(result).toBe('result')
  expect(commands.hasCommand('exposed-async-transaction')).toBe(false)
})

test('return errors from exposed async commands', async () => {
  commands.registerAsyncCommand('failing-exposed-async-command', async () => {
    throw new Error('Command failed')
  }, { exposed: true })

  const result = await new Promise(resolve => {
    commands.registerCommand('failing-exposed-async-transaction', (value, error) => resolve({ value, error }))
    commands.executeCommand('failing-exposed-async-command', 'failing-exposed-async-transaction')
  })
  expect(result.value).toBeUndefined()
  expect(result.error).toEqual(expect.objectContaining({ message: 'Command failed' }))
  expect(commands.hasCommand('failing-exposed-async-transaction')).toBe(false)
})

test('keep request contexts isolated across async commands', async () => {
  const release = []
  commands.registerAsyncCommand('context-command', async request => {
    const before = request.caller.name
    await new Promise(resolve => { release.push(resolve) })
    return [before, request.caller.name]
  }, undefined, { withContext: true })

  const results = []
  const first = { caller: { name: 'first' }, reply: (transaction, value) => results.push([transaction, value]) }
  const second = { caller: { name: 'second' }, reply: (transaction, value) => results.push([transaction, value]) }
  commands.executeCommandWithContext(first, 'context-command', 'first-transaction')
  commands.executeCommandWithContext(second, 'context-command', 'second-transaction')
  release[1]()
  release[0]()
  await new Promise(resolve => setImmediate(resolve))

  expect(results).toEqual([
    ['second-transaction', ['second', 'second']],
    ['first-transaction', ['first', 'first']]
  ])
})

test('route async replies to the caller without invoking or removing another owner\'s command', async () => {
  const foreignHandler = jest.fn()
  commands.registerCommand('foreign-transaction', foreignHandler, undefined, 'other-owner')
  commands.registerAsyncCommand('private-context-command', async () => 'secret')

  const response = await new Promise(resolve => {
    commands.executeCommandWithContext({ caller: { instanceId: 'caller' }, reply: (...args) => resolve(args) },
      'private-context-command', 'foreign-transaction')
  })
  expect(response).toEqual(['foreign-transaction', 'secret'])
  expect(foreignHandler).not.toHaveBeenCalled()
  expect(commands.hasCommand('foreign-transaction')).toBe(true)
})

test('remove only the async transaction from policy arguments', () => {
  expect(commands.getCommandArguments('private-context-command', ['transaction', 'name'])).toEqual(['name'])
  expect(commands.getCommandArguments('non-returning-command', ['name'])).toEqual(['name'])
})

test('remove command', () => {
  commands.registerCommand('remove-command', () => {}, undefined, '1')
  expect(commands.hasCommand('remove-command')).toBe(true)
  commands.removeCommand('remove-command')
  expect(commands.hasCommand('remove-command')).toBe(false)
})

test('remove all commands by owner', () => {
  commands.registerCommand('owned-command', () => {}, undefined, '1')
  expect(commands.hasCommand('owned-command')).toBe(true)
  commands.removeAllByOwner('1')
  expect(commands.hasCommand('owned-command')).toBe(false)
})

test('provide command ownership for policy decisions', () => {
  commands.registerCommand('owned-by-first', () => {}, undefined, 'first')
  commands.registerCommand('owned-by-second', () => {}, undefined, 'second')

  expect(commands.getCommandOwner('owned-by-first')).toBe('first')
  expect(commands.getCommandOwner('owned-by-second')).toBe('second')
  expect(commands.getCommandOwner('commands.listCommands')).toBeUndefined()
  expect(commands.requiresContext('context-command')).toBe(true)
  expect(commands.requiresContext('async-command')).toBe(false)
})

test('list only exposed commands through the command API', async () => {
  commands.registerCommand('listed-command', () => {}, { description: 'Listed', exposed: true })
  commands.registerCommand('hidden-command', () => {}, { description: 'Hidden' })

  const result = await new Promise(resolve => {
    commands.registerCommand('list-commands-transaction', resolve)
    commands.executeCommand('commands.listCommands', 'list-commands-transaction')
  })
  const ids = result.map(command => command.id)
  expect(ids).toContain('listed-command')
  expect(ids).not.toContain('hidden-command')
  expect(ids).not.toContain('non-returning-command')
})

test('check availability of unexposed commands through the command API', async () => {
  commands.registerCommand('private-agent-command', () => {})
  const result = await new Promise(resolve => {
    commands.registerCommand('availability-transaction', resolve)
    commands.executeCommand('commands.hasCommand', 'availability-transaction', 'private-agent-command')
  })
  expect(result).toBe(true)
  expect(commands.listCommands().map(command => command.id)).not.toContain('private-agent-command')
})
