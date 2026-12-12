afterEach(() => {
  jest.dontMock('../platform')
  jest.dontMock('../paths')
  jest.dontMock('electron')
})

test.each(['base', 'node'])('register the Node stub when loading %s first', async entry => {
  jest.doMock('../platform', () => ({ isElectron: () => false }))

  let store
  jest.isolateModules(() => {
    const DIController = require('../../shared/DIController')
    if (entry === 'node') {
      require('./node/SecretStore')
    }
    const SecretStore = require('./SecretStore')
    const NodeSecretStore = require('./node/SecretStore')
    store = DIController.main.instantiate('SecretStore')
    expect(store).toBeInstanceOf(SecretStore)
    expect(store).toBeInstanceOf(NodeSecretStore)
  })

  await expect(store.get('plugin', 'key')).rejects.toThrow('Secret storage is not available')
  await expect(store.set('plugin', 'key', 'value')).rejects.toThrow('Secret storage is not available')
  await expect(store.delete('plugin', 'key')).rejects.toThrow('Secret storage is not available')
})

test.each(['base', 'electron'])('register the Electron backend when loading %s first', entry => {
  const safeStorage = {}
  jest.doMock('../platform', () => ({ isElectron: () => true }))
  jest.doMock('../paths', () => ({ appData: '/app-data' }))
  jest.doMock('electron', () => ({ safeStorage }))

  jest.isolateModules(() => {
    const DIController = require('../../shared/DIController')
    if (entry === 'electron') {
      require('./electron/SecretStore')
    } else {
      require('./SecretStore')
    }
    const ElectronSecretStore = require('./electron/SecretStore')
    const store = DIController.main.instantiate('SecretStore')
    expect(store).toBeInstanceOf(ElectronSecretStore)
    expect(store.directory).toBe(require('node:path').join('/app-data', 'secrets'))
    expect(store.safeStorage).toBe(safeStorage)
  })
})