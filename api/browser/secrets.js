const DIController = require('../../shared/DIController')

class Secrets {
  async get () {
    throw new Error('Secrets are only available to plugin backends')
  }

  async set () {
    throw new Error('Secrets are only available to plugin backends')
  }

  async delete () {
    throw new Error('Secrets are only available to plugin backends')
  }
}

DIController.main.register('Secrets', Secrets)
