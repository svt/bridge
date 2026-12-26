function createSecrets (isNode, scope = {}) {
  let secrets
  jest.isolateModules(() => {
    const environment = require('./shared/environment')
    jest.spyOn(environment, 'isNode').mockReturnValue(isNode)
    jest.spyOn(environment, 'isBrowser').mockReturnValue(!isNode)
    require('./secrets')
    const DIController = require('../shared/DIController')
    secrets = DIController.main.instantiate('Secrets', scope)
  })
  return secrets
}

test('send secret operations through commands', async () => {
  const Commands = { executeCommand: jest.fn().mockResolvedValue('result') }
  const secrets = createSecrets(true, { Commands })

  await expect(secrets.get('key')).resolves.toBe('result')
  await secrets.set('key', 'value')
  await secrets.delete('key')
  expect(Commands.executeCommand.mock.calls).toEqual([
    ['secrets.get', 'key'],
    ['secrets.set', 'key', 'value'],
    ['secrets.delete', 'key']
  ])
})

test('reject secret operations from a browser', async () => {
  const secrets = createSecrets(false)

  await expect(secrets.get('key')).rejects.toThrow('plugin backends')
  await expect(secrets.set('key', 'value')).rejects.toThrow('plugin backends')
  await expect(secrets.delete('key')).rejects.toThrow('plugin backends')
})