const bridge = require('bridge')

/**
 * Get all commands that plugins have opted in to
 * exposing through the commands.listCommands command
 * @returns { Promise.<{ id: string, description: string, args?: object }[]> }
 */
async function getExposedCommands () {
  return (await bridge.commands.executeCommand('commands.listCommands')) || []
}

module.exports = {
  getExposedCommands
}
