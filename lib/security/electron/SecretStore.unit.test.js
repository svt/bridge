const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')

const ElectronSecretStore = require('./SecretStore')

let directory
let safeStorage
let store

beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'bridge-secrets-'))
  safeStorage = {
    isAsyncEncryptionAvailable: jest.fn().mockResolvedValue(true),
    getSelectedStorageBackend: jest.fn().mockReturnValue('gnome_libsecret'),
    encryptStringAsync: jest.fn(async value => Buffer.from(`encrypted:${value}`)),
    decryptStringAsync: jest.fn(async value => ({ result: value.toString().slice('encrypted:'.length) }))
  }
  store = new ElectronSecretStore({ directory, safeStorage })
})

afterEach(async () => {
  await fs.rm(directory, { recursive: true, force: true })
})

test('store encrypted values separately by plugin and name', async () => {
  await store.set('plugin-a', 'api-key', 'first')
  await store.set('plugin-b', 'api-key', 'second')

  expect(await store.get('plugin-a', 'api-key')).toBe('first')
  expect(await store.get('plugin-b', 'api-key')).toBe('second')
  expect(await store.get('plugin-a', 'missing')).toBeUndefined()

  const files = await fs.readdir(directory)
  expect(files).toHaveLength(2)
  expect(files).not.toContain('api-key')
  expect(safeStorage.encryptStringAsync).toHaveBeenCalledWith(JSON.stringify({ owner: 'plugin-a', name: 'api-key', value: 'first' }))
})

test('reject ciphertext copied to another plugin namespace', async () => {
  await store.set('plugin-a', 'api-key', 'first')
  await store.set('plugin-b', 'api-key', 'second')

  const files = await fs.readdir(directory)
  const firstFile = (await Promise.all(files.map(async file => ({ file, contents: await fs.readFile(path.join(directory, file), 'utf8') }))))
    .find(entry => entry.contents.includes('first'))
  const secondFile = files.find(file => file !== firstFile.file)
  await fs.copyFile(path.join(directory, firstFile.file), path.join(directory, secondFile))

  await expect(store.get('plugin-b', 'api-key')).rejects.toThrow('owner and name')
})

test('replace and delete a secret', async () => {
  await store.set('plugin-a', 'api-key', 'first')
  await store.set('plugin-a', 'api-key', 'replacement')
  expect(await store.get('plugin-a', 'api-key')).toBe('replacement')

  await store.delete('plugin-a', 'api-key')
  expect(await store.get('plugin-a', 'api-key')).toBeUndefined()
})

test('reject invalid inputs and unavailable encryption', async () => {
  await expect(store.set('', 'key', 'value')).rejects.toThrow('owner and name')
  await expect(store.set('plugin', '', 'value')).rejects.toThrow('owner and name')
  await expect(store.set('plugin', 'key', 1)).rejects.toThrow('value')

  safeStorage.isAsyncEncryptionAvailable.mockResolvedValue(false)
  await expect(store.set('plugin', 'key', 'value')).rejects.toThrow('encryption is not available')
  expect(await fs.readdir(directory)).toEqual([])
})