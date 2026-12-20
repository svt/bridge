require('../api/SAuth')
require('../api/SCommands')
require('../api/SRequestDispatcher')
require('../api/SSecrets')
require('./WorkspaceSockets')

const DIController = require('../../shared/DIController')

test('deny browser secret requests even when their headers claim a plugin identity', async () => {
  const commands = DIController.main.instantiate('SCommands', { Workspace: {} })
  const auth = DIController.main.instantiate('SAuth', { Workspace: {}, SCommands: commands })
  const requestDispatcher = DIController.main.instantiate('SRequestDispatcher', { SAuth: auth, SCommands: commands })
  const store = { get: jest.fn(), set: jest.fn(), delete: jest.fn() }
  DIController.main.instantiate('SSecrets', { SCommands: commands, SecretStore: store })
  const dispatch = jest.spyOn(commands, 'executeCommandWithContext')
  const sockets = DIController.main.instantiate('WorkspaceSockets')
  sockets.setWorkspace({ api: { auth, commands, requestDispatcher } })

  await sockets.handleMessage({ id: 'browser' }, {}, {
    command: 'secrets.get',
    args: ['transaction', 'api-key'],
    headers: { principal: { type: 'plugin', name: 'plugin-a' } }
  })

  expect(store.get).not.toHaveBeenCalled()
  expect(dispatch).not.toHaveBeenCalled()
})