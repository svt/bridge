// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

/**
 * @file Global logging configuration and file output for
 *       the whole process, not individual workspaces
 */

const path = require('node:path')
const util = require('node:util')
const fs = require('node:fs')

const FileStreamRotator = require('file-stream-rotator')

const Logger = require('./Logger')

/**
 * Define the maximum size of a log file
 *
 * If MAX_LOG_FILES is reached and each is as approx MAX_LOG_FILE_SIZE,
 * the oldest file will be removed and a new one will be created
 *
 * @type { string }
 */
const MAX_LOG_FILE_SIZE = '10m'

/**
 * Define how many log files can exist at one time,
 * including the one currently being written to
 */
const MAX_LOG_FILES = '5'

let stream
let openStreams = 0
let resolveClose
let removeSink
let closePromise
let clearPromise
let shuttingDown = false

/**
 * Restore the log level from LOG_LEVEL or the saved file
 * @param {string} filePath Path to the saved level
 */
function configureLevel (filePath) {
  let savedLevel
  try {
    savedLevel = fs.readFileSync(filePath, 'utf8').trim()
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('Unable to read log level:', err.message)
  }

  try {
    Logger.setLevel(process.env.LOG_LEVEL || savedLevel || 'debug')
  } catch (err) {
    console.error('Invalid log level in file or LOG_LEVEL:', err.message)
    Logger.setLevel('debug')
  }
}

/**
 * Save and apply a log level
 * @param {string} level Log level to use
 * @param {string} filePath Path to the saved level
 */
function setLevel (level, filePath) {
  if (typeof level !== 'string' || !Object.hasOwn(Logger.levels, level)) {
    throw new Error(`Invalid log level: ${level}`)
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 })
  const temporaryFile = `${filePath}.${process.pid}.tmp`

  try {
    fs.writeFileSync(temporaryFile, level, { mode: 0o600 })
    fs.renameSync(temporaryFile, filePath)
  } catch (err) {
    try {
      fs.unlinkSync(temporaryFile)
    } catch (_) {}

    throw err
  }

  Logger.setLevel(level)
}

/**
 * Get the current log level
 * @returns { string }
 */
function getLevel () {
  return Logger.getLevel()
}

/**
 * Start writing logs to rotating files
 * @param {string} directory Directory for log files
 */
function initialize (directory) {
  shuttingDown = false
  try {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
    stream = FileStreamRotator.getStream({
      filename: path.join(directory, 'bridge'),
      extension: '.log',
      size: MAX_LOG_FILE_SIZE,
      max_logs: MAX_LOG_FILES,
      audit_file: path.join(directory, 'audit.json'),
      end_stream: true,
      file_options: { flags: 'a', mode: 0o600 }
    })
    openStreams = 1

    stream.on('new', () => {
      openStreams += 1
    })

    stream.on('close', () => {
      openStreams -= 1
      if (openStreams === 0 && resolveClose) resolveClose()
    })

    stream.on('error', err => {
      removeSink?.()
      removeSink = undefined
      console.error('Unable to write logs:', err.message)
    })

    removeSink = Logger.addSink((...args) => {
      const message = util.stripVTControlCharacters(util.formatWithOptions({ colors: false }, ...args))
      stream.write(`${new Date().toISOString()} ${message}\n`)
    })
  } catch (err) {
    console.error('Unable to initialize log file:', err.message)
  }
}

/**
 * Stop writing logs and wait for open files to close
 * @returns {Promise<void>}
 */
function closeStream () {
  removeSink?.()
  removeSink = undefined
  if (closePromise) {
    return closePromise
  }
  if (!stream) {
    return Promise.resolve()
  }

  const current = stream
  stream = undefined

  closePromise = new Promise(resolve => {
    if (openStreams === 0) {
      return resolve()
    }

    resolveClose = resolve
    current.end()
  }).finally(() => { closePromise = undefined })
  return closePromise
}

/**
 * Stop writing logs and wait for open files to close
 * @returns {Promise<void>}
 */
function close () {
  shuttingDown = true

  if (clearPromise) {
    return clearPromise
      .catch(() => {})
      .then(closeStream)
  }

  return closeStream()
}

/**
 * Remove log files and resume file logging if it was active
 * @param {string} directory Directory for log files
 * @returns {Promise<void>}
 */
function clear (directory) {
  if (clearPromise) return clearPromise
  const restart = Boolean(removeSink) && !shuttingDown

  clearPromise = (async () => {
    try {
      await closeStream()
      let files
      try {
        files = await fs.promises.readdir(directory)
      } catch (err) {
        if (err.code === 'ENOENT') return
        throw err
      }

      for (const file of files) {
        if (!/^bridge\.\d+\.log$/.test(file)) continue
        const filePath = path.join(directory, file)
        try {
          const stats = await fs.promises.lstat(filePath)
          if (stats.isFile()) {
            await fs.promises.unlink(filePath)
          }
        } catch (err) {
          if (err.code !== 'ENOENT') {
            throw err
          }
        }
      }
    } finally {
      if (restart && !shuttingDown) {
        initialize(directory)
      }
    }
  })().finally(() => {
    clearPromise = undefined
  })

  return clearPromise
}

module.exports = {
  initialize,
  configureLevel,
  setLevel,
  getLevel,
  close,
  clear
}
