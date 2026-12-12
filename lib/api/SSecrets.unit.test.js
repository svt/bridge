require('./SAuth')
require('./SSecrets')

const DIController = require('../../shared/DIController')

function makeInstance () {
  const SAuth = DIController.main.instantiate('SAuth', { Workspace: {} })
  const SecretStore = {
    get: jest.fn().mockResolvedValue('value'),
    set: jest.fn(),
    delete: jest.fn()
  }
  const instance = DIController.main.instantiate('SSecrets', { SAuth, SecretStore })
  return { instance, SecretStore }
}

test('authorize plugin operations within the host-assigned namespace', async () => {
  const { instance, SecretStore } = makeInstance()
  const principal = { type: 'plugin', name: 'plugin-a' }

  await instance.execute('secrets.set', principal, 'api-key', 'value')
  expect(SecretStore.set).toHaveBeenCalledWith('plugin-a', 'api-key', 'value')
  await expect(instance.execute('secrets.get', principal, 'api-key')).resolves.toBe('value')
  expect(SecretStore.get).toHaveBeenCalledWith('plugin-a', 'api-key')
  await instance.execute('secrets.delete', principal, 'api-key')
  expect(SecretStore.delete).toHaveBeenCalledWith('plugin-a', 'api-key')
})

test('deny missing identities, invalid names, and unknown operations', async () => {
  const { instance, SecretStore } = makeInstance()
  await expect(instance.execute('secrets.get', undefined, 'api-key')).rejects.toThrow('Unauthorized')
  await expect(instance.execute('secrets.get', { type: 'user', name: 'plugin-a' }, 'api-key')).rejects.toThrow('Unauthorized')
  await expect(instance.execute('secrets.get', { type: 'plugin', name: 'plugin-a' }, '')).rejects.toThrow('Unauthorized')
  await expect(instance.execute('secrets.list', { type: 'plugin', name: 'plugin-a' }, 'api-key')).rejects.toThrow('Unauthorized')
  expect(SecretStore.get).not.toHaveBeenCalled()
})

test('resolve the same secret name separately for each plugin', async () => {
  const { instance, SecretStore } = makeInstance()
  SecretStore.get.mockImplementation(async (owner, name) => `${owner}:${name}`)

  await expect(instance.execute('secrets.get', { type: 'plugin', name: 'plugin-a' }, 'api-key'))
    .resolves.toBe('plugin-a:api-key')
  await expect(instance.execute('secrets.get', { type: 'plugin', name: 'plugin-b' }, 'api-key'))
    .resolves.toBe('plugin-b:api-key')
})

test('deny secret commands without a trusted plugin identity', async () => {
  const SAuth = DIController.main.instantiate('SAuth', { Workspace: {} })
  await expect(SAuth.authorizeCommand('secrets.get', ['api-key']))
    .rejects.toThrow('Unauthorized')
})

test('fail closed when no platform secret backend is available', async () => {
  const SAuth = DIController.main.instantiate('SAuth', { Workspace: {} })
  const instance = DIController.main.instantiate('SSecrets', { SAuth })

  await expect(instance.execute('secrets.get', { type: 'plugin', name: 'plugin-a' }, 'api-key'))
    .rejects.toThrow('Secret storage is not available')
})