// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

const fs = require('node:fs')

const DIController = require('../../shared/DIController')
const DIBase = require('../../shared/DIBase')

const ApiError = require('../error/ApiError')

const platform = require('../platform')
const logging = require('../logging')
const paths = require('../paths')

class SLogger extends DIBase {
  constructor (...args) {
    super(...args)

    this.props.SCommands.registerAsyncCommand('logger.setLevel', this.setLevel.bind(this), {
      label: 'Set log level',
      description: 'Set the log level for this application',
      args: {
        type: 'array',
        prefixItems: [{ type: 'string', title: 'Log level', enum: ['debug', 'info', 'warn', 'error'] }],
        minItems: 1,
        maxItems: 1
      },
      exposed: true
    })

    this.props.SCommands.registerAsyncCommand('logger.openDirectory', this.openDirectory.bind(this), {
      label: 'Open log directory',
      description: 'Open the log directory on this computer',
      exposed: true
    })
  }

  /**
   * Set the global log level
   * @param { string } level
   */
  setLevel (level) {
    logging.setLevel(level, paths.logLevel)
  }

  /**
   * Open the log directory
   */
  async openDirectory () {
    if (!platform.isElectron()) {
      throw new ApiError('Opening the log directory requires Electron', 'ERR_API_LOGGER_UNSUPPORTED')
    }

    await fs.promises.mkdir(paths.logs, { recursive: true, mode: 0o700 })
    const error = await require('electron').shell.openPath(paths.logs)

    if (error) {
      throw new ApiError(error, 'ERR_API_LOGGER_OPEN_DIRECTORY')
    }
  }
}

DIController.main.register('SLogger', SLogger, [
  'SCommands'
])
