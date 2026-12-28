// SPDX-FileCopyrightText: 2022 Sveriges Television AB
//
// SPDX-License-Identifier: MIT

const electron = require('electron')

const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert')

const platform = require('./platform')

;(function () {
  assert(
    platform.isElectron() || process.env.APP_DATA_BASE_PATH,
    'Missing required env variable APP_DATA_BASE_PATH since we\'re not running in Electron'
  )
})()

/**
 * The base path for
 * application data,
 *
 * this includes but is
 * not limited to plugins
 * and settings
 *
 * @type { string }
 */
const appData = process.env.APP_DATA_BASE_PATH
  ? path.join(__dirname, process.env.APP_DATA_BASE_PATH)
  : electron.app.getPath('userData')

exports.appData = appData

/**
 * The base path for log files
 * @type { string }
 */
const logs = path.join(appData, 'logs')
exports.logs = logs

/**
 * The base path for the file
 * storing the selected log level
 *
 * @type { string }
 */
const logLevel = path.join(appData, 'log-level')
exports.logLevel = logLevel

/**
 * The base path for plugins
 * @type { string }
 */
const plugins = path.join(appData, '/plugins')
exports.plugins = plugins

/**
 * The base path for
 * internal plugins
 * @type { string }
 */
const internalPlugins = path.join(__dirname, '../plugins')
exports.internalPlugins = internalPlugins

/**
 * The base path for temporary files
 * that will be removed when the
 * application cleans its state
 * @type { string }
 */
const temp = path.join(appData, '/temp')
exports.temp = temp

/**
 * The user defaults file for storing
 * user specific settings
 * @type { string }
 */
const userDefaults = path.join(appData, '/UserDefaults.json')
exports.userDefaults = userDefaults

/**
 * Check whether or not
 * a path is a file
 * @param { string } filePath
 * @returns { boolean }
 */
async function pathIsFile (filePath) {
  try {
    const stat = await fs.promises.stat(filePath)
    return stat.isFile()
  } catch {
    return false
  }
}
exports.pathIsFile = pathIsFile
