const DIController = require('../../shared/DIController')

class Secrets {
  constructor (props) {
    this.props = props
  }

  /**
   * Get a secret owned by this plugin
   * @param { string } name
   * @returns { Promise.<string | undefined> }
   */
  get (name) {
    return this.props.Commands.executeCommand('secrets.get', name)
  }

  /**
   * Store a secret owned by this plugin
   * @param { string } name
   * @param { string } value
   * @returns { Promise.<void> }
   */
  set (name, value) {
    return this.props.Commands.executeCommand('secrets.set', name, value)
  }

  /**
   * Delete a secret owned by this plugin
   * @param { string } name
   * @returns { Promise.<void> }
   */
  delete (name) {
    return this.props.Commands.executeCommand('secrets.delete', name)
  }
}

DIController.main.register('Secrets', Secrets, [
  'Commands'
])
