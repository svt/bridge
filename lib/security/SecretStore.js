const platform = require('../platform')

class SecretStore {
  /**
   * Get a secret by owner and name
   * @param { string } owner
   * @param { string } name
   * @returns { Promise.<string | undefined> }
   */
  async get (owner, name) {
    throw new Error('Secret storage is not available')
  }

  /**
   * Store a secret for an owner
   * @param { string } owner
   * @param { string } name
   * @param { string } value
   * @returns { Promise.<void> }
   */
  async set (owner, name, value) {
    throw new Error('Secret storage is not available')
  }

  /**
   * Delete a secret for an owner
   * @param { string } owner
   * @param { string } name
   * @returns { Promise.<void> }
   */
  async delete (owner, name) {
    throw new Error('Secret storage is not available')
  }
}

module.exports = SecretStore

if (platform.isElectron()) {
  require('./electron/SecretStore')
} else {
  require('./node/SecretStore')
}
