// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

const fs = require('node:fs')
const path = require('node:path')

const DIController = require('../../shared/DIController')
const DIBase = require('../../shared/DIBase')

const ApiError = require('../error/ApiError')

const platform = require('../platform')
const logging = require('../logging')
const paths = require('../paths')

class SLogger extends DIBase {
  constructor (...args) {
    super(...args)

    this.props.SCommands.registerAsyncCommand('logger.setLogLevel', this.setLevel.bind(this), {
      label: 'Set log level',
      description: 'Set the global log level',
      args: {
        type: 'array',
        prefixItems: [{ type: 'string', title: 'Log level', enum: ['debug', 'info', 'warn', 'error'] }],
        minItems: 1,
        maxItems: 1
      },
      exposed: true
    })

    this.props.SCommands.registerAsyncCommand('logger.getLogLevel', this.getLevel.bind(this), {
      label: 'Get log level',
      description: 'Get the current global log level',
      exposed: true
    })

    this.props.SCommands.registerAsyncCommand('logger.openDirectory', this.openDirectory.bind(this), {
      label: 'Open log directory',
      description: 'Open the log directory on this computer',
      exposed: true
    })

    this.props.SCommands.registerAsyncCommand('logger.getLogSize', this.getSize.bind(this), {
      label: 'Get log size',
      description: 'Get the total size of log files in bytes',
      exposed: true
    })

    this.props.SCommands.registerAsyncCommand('logger.clearLogs', this.clear.bind(this), {
      label: 'Clear logs',
      description: 'Delete the log files',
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
   * Get the global log level
   * @returns { string } level
   */
  getLevel (level) {
    return logging.getLevel()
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

  /**
   * Get the total size of log files in bytes
   * @returns { Promise<number> }
   */
  async getSize () {
    try {
      const files = await fs.promises.readdir(paths.logs)
      let total = 0

      for (const file of files) {
        if (!/^bridge\.\d+\.log$/.test(file)) continue

        try {
          const stats = await fs.promises.lstat(path.join(paths.logs, file))
          if (stats.isFile()) total += stats.size
        } catch (err) {
          if (err.code !== 'ENOENT') throw err
        }
      }

      return total
    } catch (err) {
      if (err.code === 'ENOENT') return 0
      throw new ApiError(`Unable to calculate log size: ${err.message}`, 'ERR_API_LOGGER_SIZE')
    }
  }

  /**
   * Remove log files
   * @returns { Promise<void> }
   */
  async clear () {
    try {
      await logging.clear(paths.logs)

      /*
      Show a message showing that logs were cleared,
      whether this should be called here is debatable
      */
      this.props.SMessages.createTextMessage({
        text: 'Cleared application log files',
        force: true
      })
    } catch (err) {
      throw new ApiError(`Unable to clear logs: ${err.message}`, 'ERR_API_LOGGER_CLEAR')
    }
  }
}

DIController.main.register('SLogger', SLogger, [
  'SCommands',
  'SMessages'
])
