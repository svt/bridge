const DIController = require('../../shared/DIController')
const DIBase = require('../../shared/DIBase')

require('../security/SecretStore')

class SSecrets extends DIBase {
  constructor (...args) {
    super(...args)
    this.props.SCommands.registerAsyncCommand('secrets.get', this.get.bind(this), undefined, { withContext: true })
    this.props.SCommands.registerAsyncCommand('secrets.set', this.set.bind(this), undefined, { withContext: true })
    this.props.SCommands.registerAsyncCommand('secrets.delete', this.delete.bind(this), undefined, { withContext: true })
  }

  get (context, name) {
    return this.props.SecretStore.get(context.principal.name, name)
  }

  set (context, name, value) {
    return this.props.SecretStore.set(context.principal.name, name, value)
  }

  delete (context, name) {
    return this.props.SecretStore.delete(context.principal.name, name)
  }
}

DIController.main.register('SSecrets', SSecrets, [
  'SCommands',
  'SecretStore'
])
