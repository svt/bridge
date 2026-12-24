require('./items')

const DIController = require('../shared/DIController')

function makeItems (item, commandResult) {
  const commands = {
    executeCommand: jest.fn(command => command === 'items.getItem' ? Promise.resolve(item) : commandResult)
  }
  const instance = DIController.main.instantiate('Items', {
    Commands: commands,
    Events: { intercept: jest.fn(), hasRemoteHandler: () => false },
    State: { getLocalState: () => ({}) },
    Types: { getType: async () => ({ properties: {} }) },
    Variables: { getAllVariables: async () => ({}) },
    Client: {}
  })
  return { instance, commands }
}

test.each([
  ['immediate', {}, {}, 'items.playItem'],
  ['scheduled', { delay: 100 }, {}, 'items.scheduleItem'],
  ['delay override', { delay: 100 }, { immediate: true }, 'items.playItem']
])('playItem waits for the %s command', async (name, data, opts, expectedCommand) => {
  let resolveCommand
  const commandResult = new Promise(resolve => { resolveCommand = resolve })
  const { instance, commands } = makeItems({ id: 'item', type: 'test.type', data }, commandResult)
  let settled = false
  const result = instance.playItem('item', opts).then(value => {
    settled = true
    return value
  })

  await new Promise(resolve => setImmediate(resolve))
  expect(commands.executeCommand).toHaveBeenLastCalledWith(expectedCommand, expect.objectContaining({ id: 'item' }), expectedCommand === 'items.scheduleItem' ? 100 : opts)
  expect(settled).toBe(false)
  resolveCommand('accepted')
  await expect(result).resolves.toBe('accepted')
})

test.each([{}, { delay: 100 }])('playItem propagates command failures for data %o', async data => {
  const { instance } = makeItems({ id: 'item', type: 'test.type', data }, Promise.reject(new Error('Command failed')))
  await expect(instance.playItem('item')).rejects.toThrow('Command failed')
})