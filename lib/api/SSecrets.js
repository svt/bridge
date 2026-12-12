const DIController = require('../../shared/DIController')
const DIBase = require('../../shared/DIBase')

require('../security/SecretStore')

class SSecrets extends DIBase {
  /**
   * Authorize a secret operation and use the plugin's namespace
   * @param { string } command
   * @param { Object } principal Trusted plugin identity
   * @param { string } name
   * @param { string } value
   * @returns { Promise.<string | undefined> }
   */
  async execute (command, principal, name, value) {
    await this.props.SAuth.authorizeCommand(command, [name], undefined, principal)

    switch (command) {
      case 'secrets.get':
        return this.props.SecretStore.get(principal.name, name)
      case 'secrets.set':
        return this.props.SecretStore.set(principal.name, name, value)
      case 'secrets.delete':
        return this.props.SecretStore.delete(principal.name, name)
      default:
        throw new Error('Unknown secret operation')
    }
  }
}

DIController.main.register('SSecrets', SSecrets, [
  'SAuth',
  'SecretStore'
])
