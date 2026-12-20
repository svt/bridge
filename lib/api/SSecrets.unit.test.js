require('./SAuth')
require('./SCommands')
require('./SSecrets')

const DIController = require('../../shared/DIController')

function makeInstance (usePlatformStore = false) {
  const SCommands = DIController.main.instantiate('SCommands', { Workspace: {} })
  const SAuth = DIController.main.instantiate('SAuth', { Workspace: {}, SCommands })
  const SecretStore = {
    get: jest.fn().mockResolvedValue('value'),
    set: jest.fn(),
    delete: jest.fn()
  }
  const scope = usePlatformStore ? { SCommands } : { SCommands, SecretStore }
  DIController.main.instantiate('SSecrets', scope)

  async function execute (principal, command, ...args) {
    const requestContext = { callerId: 'caller', principal, hasReply: true }
    await SAuth.authorizeCommand(command, args, undefined, requestContext)
    return new Promise((resolve, reject) => {
      const reply = (_transaction, result, error) => error ? reject(new Error(error.message)) : resolve(result)
      SCommands.executeCommandWithContext({ ...requestContext, reply }, command, 'transaction', ...args)
    })
  }

  return { execute, SecretStore, SCommands }
}

test('authorize plugin operations within the host-assigned namespace', async () => {
  const { execute, SecretStore, SCommands } = makeInstance()
  const principal = { type: 'plugin', name: 'plugin-a' }

  await execute(principal, 'secrets.set', 'api-key', 'value')
  expect(SecretStore.set).toHaveBeenCalledWith('plugin-a', 'api-key', 'value')
  await expect(execute(principal, 'secrets.get', 'api-key')).resolves.toBe('value')
  expect(SecretStore.get).toHaveBeenCalledWith('plugin-a', 'api-key')
  await execute(principal, 'secrets.delete', 'api-key')
  expect(SecretStore.delete).toHaveBeenCalledWith('plugin-a', 'api-key')
  expect(SCommands.listCommands().map(command => command.id)).not.toContain('secrets.get')
})

test('deny missing identities, invalid names, and unknown operations', async () => {
  const { execute, SecretStore } = makeInstance()
  await expect(execute(undefined, 'secrets.get', 'api-key')).rejects.toThrow('Unauthorized')
  await expect(execute({ type: 'client', id: 'client-a' }, 'secrets.get', 'api-key')).rejects.toThrow('Unauthorized')
  await expect(execute({ type: 'plugin', name: 'plugin-a' }, 'secrets.get', '')).rejects.toThrow('Unauthorized')
  await expect(execute({ type: 'plugin', name: 'plugin-a' }, 'secrets.list', 'api-key')).rejects.toThrow('Unauthorized')
  expect(SecretStore.get).not.toHaveBeenCalled()
})

test('resolve the same secret name separately for each plugin', async () => {
  const { execute, SecretStore } = makeInstance()
  SecretStore.get.mockImplementation(async (owner, name) => `${owner}:${name}`)

  await expect(execute({ type: 'plugin', name: 'plugin-a' }, 'secrets.get', 'api-key'))
    .resolves.toBe('plugin-a:api-key')
  await expect(execute({ type: 'plugin', name: 'plugin-b' }, 'secrets.get', 'api-key'))
    .resolves.toBe('plugin-b:api-key')
})

test('deny indirect secret commands through policy', async () => {
  const { execute, SecretStore } = makeInstance()
  const principal = { type: 'plugin', name: 'plugin-a' }
  await expect(execute(principal, 'events.triggerCommand', 'event', 'secrets.get')).rejects.toThrow('Unauthorized')
  expect(SecretStore.get).not.toHaveBeenCalled()
})

test('authorize command removal only for the owning caller', async () => {
  const { SCommands } = makeInstance()
  const SAuth = DIController.main.instantiate('SAuth', { Workspace: {}, SCommands })
  const request = { callerId: 'caller', principal: { type: 'plugin', name: 'plugin-a' } }
  SCommands.registerCommand('owned-command', () => {}, undefined, 'caller')
  SCommands.registerCommand('other-command', () => {}, undefined, 'other')

  await expect(SAuth.authorizeCommand('commands.removeCommand', ['owned-command'], undefined, request)).resolves.toBe(true)
  await expect(SAuth.authorizeCommand('commands.removeCommand', ['other-command'], undefined, request)).rejects.toThrow('Unauthorized')
  await expect(SAuth.authorizeCommand('commands.removeCommand', ['secrets.get'], undefined, request)).rejects.toThrow('Unauthorized')
  await expect(SAuth.authorizeCommand('commands.removeAllByOwner', ['caller'], undefined, request)).resolves.toBe(true)
  await expect(SAuth.authorizeCommand('commands.removeAllByOwner', ['other'], undefined, request)).rejects.toThrow('Unauthorized')
})

test('deny indirect commands that do not yet exist', async () => {
  const { SCommands } = makeInstance()
  const SAuth = DIController.main.instantiate('SAuth', { Workspace: {}, SCommands })
  const request = { callerId: 'caller', principal: { type: 'plugin', name: 'plugin-a' } }
  await expect(SAuth.authorizeCommand('events.triggerCommand', ['event', 'future-command'], undefined, request))
    .rejects.toThrow('Unauthorized')
})

test('authorize event callbacks only for the registering caller', async () => {
  const { SCommands } = makeInstance()
  const SAuth = DIController.main.instantiate('SAuth', { Workspace: {}, SCommands })
  const request = { callerId: 'caller', principal: { type: 'plugin', name: 'plugin-a' } }
  SCommands.registerCommand('own-callback', () => {}, undefined, 'caller')
  SCommands.registerCommand('other-callback', () => {}, undefined, 'other')

  await expect(SAuth.authorizeCommand('events.triggerCommand', ['event', 'own-callback'], undefined, request))
    .resolves.toBe(true)
  await expect(SAuth.authorizeCommand('events.triggerCommand', ['event', 'other-callback'], undefined, request))
    .rejects.toThrow('Unauthorized')
})

test('fail closed when no platform secret backend is available', async () => {
  const { execute } = makeInstance(true)
  await expect(execute({ type: 'plugin', name: 'plugin-a' }, 'secrets.get', 'api-key'))
    .rejects.toThrow('Secret storage is not available')
})
