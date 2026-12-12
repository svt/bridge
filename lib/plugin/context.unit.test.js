jest.mock('worker_threads', () => ({ Worker: jest.fn() }))

const { EventEmitter } = require('events')
const { Worker } = require('worker_threads')
const context = require('./context')

test('route secret requests using the host-created plugin identity', async () => {
  const worker = new EventEmitter()
  worker.postMessage = jest.fn()
  Worker.mockImplementation(() => worker)

  const workspace = {
    api: {
      secrets: { execute: jest.fn().mockResolvedValue('value') },
      commands: { executeCommand: jest.fn(), removeAllByOwner: jest.fn() },
      auth: { authorizeCommand: jest.fn() }
    }
  }
  const plugin = context.factory(workspace, { name: 'plugin-a' })
  plugin.activate()

  worker.emit('message', {
    command: 'secrets.get',
    args: ['transaction', 'api-key'],
    headers: { principal: { type: 'plugin', name: 'plugin-b' } }
  })
  await new Promise(resolve => setImmediate(resolve))

  expect(workspace.api.secrets.execute).toHaveBeenCalledWith(
    'secrets.get', { type: 'plugin', name: 'plugin-a' }, 'api-key', undefined
  )
  expect(worker.postMessage).toHaveBeenCalledWith({ command: 'transaction', args: ['value'] })
  expect(workspace.api.commands.executeCommand).not.toHaveBeenCalled()
})

test('return secret errors only to the requesting worker', async () => {
  const worker = new EventEmitter()
  worker.postMessage = jest.fn()
  Worker.mockImplementation(() => worker)

  const workspace = {
    api: {
      secrets: { execute: jest.fn().mockRejectedValue(new Error('Unauthorized')) },
      commands: { executeCommand: jest.fn(), removeAllByOwner: jest.fn() },
      auth: { authorizeCommand: jest.fn() }
    }
  }
  context.factory(workspace, { name: 'plugin-a' }).activate()
  worker.emit('message', { command: 'secrets.get', args: ['transaction', 'api-key'] })
  await new Promise(resolve => setImmediate(resolve))

  expect(worker.postMessage).toHaveBeenCalledWith({
    command: 'transaction',
    args: [undefined, { message: 'Unauthorized' }]
  })
  expect(workspace.api.commands.executeCommand).not.toHaveBeenCalled()
})