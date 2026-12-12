const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')

const DIController = require('../../../shared/DIController')
const platform = require('../../platform')
const SecretStore = require('../SecretStore')

class ElectronSecretStore extends SecretStore {
  constructor ({ directory, safeStorage } = {}) {
    super()
    this.directory = directory || path.join(require('../../paths').appData, 'secrets')
    this.safeStorage = safeStorage || require('electron').safeStorage
  }

  async #getPath (owner, name) {
    if (typeof owner !== 'string' || !owner || typeof name !== 'string' || !name) {
      throw new Error('Secret owner and name must be non-empty strings')
    }

    if (!await this.safeStorage.isAsyncEncryptionAvailable()) {
      throw new Error('Secret encryption is not available')
    }

    if (process.platform === 'linux' && this.safeStorage.getSelectedStorageBackend() === 'basic_text') {
      throw new Error('Secret encryption requires a system credential store')
    }

    const id = crypto.createHash('sha256').update(JSON.stringify([owner, name])).digest('hex')
    return path.join(this.directory, id)
  }

  async get (owner, name) {
    const file = await this.#getPath(owner, name)
    let encrypted
    try {
      encrypted = await fs.readFile(file)
    } catch (err) {
      if (err.code === 'ENOENT') return undefined
      throw err
    }

    const { result } = await this.safeStorage.decryptStringAsync(encrypted)
    const secret = JSON.parse(result)
    if (secret.owner !== owner || secret.name !== name || typeof secret.value !== 'string') {
      throw new Error('Secret does not match its owner and name')
    }
    return secret.value
  }

  async set (owner, name, value) {
    if (typeof value !== 'string') {
      throw new Error('Secret value must be a string')
    }

    const file = await this.#getPath(owner, name)
    const encrypted = await this.safeStorage.encryptStringAsync(JSON.stringify({ owner, name, value }))
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 })

    const temporary = `${file}.${crypto.randomUUID()}.tmp`
    try {
      await fs.writeFile(temporary, encrypted, { mode: 0o600, flag: 'wx' })
      await fs.rename(temporary, file)
    } finally {
      await fs.rm(temporary, { force: true })
    }
  }

  async delete (owner, name) {
    const file = await this.#getPath(owner, name)
    await fs.rm(file, { force: true })
  }
}

module.exports = ElectronSecretStore

if (platform.isElectron()) {
  DIController.main.register('SecretStore', ElectronSecretStore)
}
