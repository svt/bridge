const DIController = require('../shared/DIController')
const environment = require('./shared/environment')

class Secrets {
  constructor (props) {
    this.props = props
  }

  #execute (command, ...args) {
    if (environment.isBrowser()) {
      return Promise.reject(new Error('Secrets are only available to plugin backends'))
    }
    return this.props.Commands.executeCommand(command, ...args)
  }

  /**
   * Get a secret owned by this plugin
   * @param { string } name
   * @returns { Promise.<string | undefined> }
   */
  get (name) {
    return this.#execute('secrets.get', name)
  }

  /**
   * Store a secret owned by this plugin
   * @param { string } name
   * @param { string } value
   * @returns { Promise.<void> }
   */
  set (name, value) {
    return this.#execute('secrets.set', name, value)
  }

  /**
   * Delete a secret owned by this plugin
   * @param { string } name
   * @returns { Promise.<void> }
   */
  delete (name) {
    return this.#execute('secrets.delete', name)
  }
}

DIController.main.register('Secrets', Secrets, [
  'Commands'
])
