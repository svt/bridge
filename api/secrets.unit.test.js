require('./secrets')

const DIController = require('../shared/DIController')
const environment = require('./shared/environment')

afterEach(() => jest.restoreAllMocks())

test('send secret operations through commands', async () => {
  jest.spyOn(environment, 'isBrowser').mockReturnValue(false)
  const Commands = { executeCommand: jest.fn().mockResolvedValue('result') }
  const secrets = DIController.main.instantiate('Secrets', { Commands })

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
  jest.spyOn(environment, 'isBrowser').mockReturnValue(true)
  const Commands = { executeCommand: jest.fn() }
  const secrets = DIController.main.instantiate('Secrets', { Commands })

  await expect(secrets.get('key')).rejects.toThrow('plugin backends')
  await expect(secrets.set('key', 'value')).rejects.toThrow('plugin backends')
  await expect(secrets.delete('key')).rejects.toThrow('plugin backends')
  expect(Commands.executeCommand).not.toHaveBeenCalled()
})