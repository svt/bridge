const DIController = require('../../../shared/DIController')
const platform = require('../../platform')
const SecretStore = require('../SecretStore')

class NodeSecretStore extends SecretStore {}

module.exports = NodeSecretStore

if (!platform.isElectron()) {
  DIController.main.register('SecretStore', NodeSecretStore)
}
