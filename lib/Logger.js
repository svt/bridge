// SPDX-FileCopyrightText: 2022 Sveriges Television AB
//
// SPDX-License-Identifier: MIT

const DEFAULT_LOG_LEVEL = process.env.LOG_LEVEL || 'debug'

function defaultFormatter (type, logger, ctx, ...args) {
  return [`${type} [${logger.meta?.name}]${ctx?.caller ? ` (${ctx.caller})` : ''}`, ...args]
}

class Logger {
  /**
   * @private
   * @type { Function.<String[]> }
   */
  #formatter

  /**
   * @private
   * @type { Logger | undefined }
   */
  static #instance

  static #level = DEFAULT_LOG_LEVEL

  static #sinks = new Set()

  /**
   * Add a log sink
    *
   * The returned function is
   * used to remove the sink
    *
   * @param { Function } sink Function called with the log arguments
   * @returns { Function } Function to remove the sink
   */
  static addSink (sink) {
    if (typeof sink !== 'function') {
      throw new TypeError('Log sink must be a function')
    }

    Logger.#sinks.add(sink)
    return () => Logger.#sinks.delete(sink)
  }

  static #writeToSinks (...args) {
    for (const sink of Logger.#sinks) {
      sink(...args)
    }
  }

  static setLevel (level) {
    if (typeof level !== 'string' || !Object.hasOwn(Logger.levels, level)) {
      throw new Error(`Invalid log level: ${level}`)
    }
    Logger.#level = level
  }

  static getLevel () {
    return Logger.#level
  }

  /**
   * Get the singleton instance
   * of this class
   * @returns { Logger }
   */
  static getInstance () {
    if (!this.#instance) {
      this.#instance = new Logger({ name: 'global' })
    }
    return this.#instance
  }

  /**
   * An enumeration of the
   * available logging levels
   * @type { Object.<String, Number> }
   */
  static get levels () {
    return Object.freeze({
      debug: 0,
      info: 1,
      warn: 2,
      error: 3
    })
  }

  /**
   * A map of helper functions
   * for coloring strings
   * @type { Object.<String, (String) => String> }
   */
  static get color () {
    return Object.freeze({
      red: str => Logger.#color(str, '\x1b[31m'),
      yellow: str => Logger.#color(str, '\x1b[33m'),
      blue: str => Logger.#color(str, '\x1b[34m'),
      cyan: str => Logger.#color(str, '\x1b[36m')
    })
  }

  /**
   * @private
   */
  static #color (str, color) {
    return `${color}${str}\x1b[0m`
  }

  /**
   * Prefer creating a custom logger before
   * using this static function
   *
   * A static implementation of debug logging,
   * using the default singleton logger instance
   * @param {...any} args
   */
  static debug (...args) {
    Logger.getInstance().debug(...args)
  }

  /**
   * Prefer creating a custom logger before
   * using this static function
   *
   * A static implementation of info logging,
   * using the default singleton logger instance
   * @param {...any} args
   */
  static info (...args) {
    Logger.getInstance().info(...args)
  }

  /**
   * Prefer creating a custom logger before
   * using this static function
   *
   * A static implementation of warn logging,
   * using the default singleton logger instance
   * @param {...any} args
   */
  static warn (...args) {
    Logger.getInstance().warn(...args)
  }

  /**
   * Prefer creating a custom logger before
   * using this static function
   *
   * A static implementation of error logging,
   * using the default singleton logger instance
   * @param {...any} args
   */
  static error (...args) {
    Logger.getInstance().error(...args)
  }

  /**
   * Prefer creating a custom logger before
   * using this static function
   *
   * A static implementation of raw logging that will
   * log the input without applying any formatter
   * using the default singleton logger instance
   * @param {...any} args
   */
  static raw (...args) {
    Logger.getInstance().raw(...args)
  }

  /**
   * Log a debug message
   * @param {...any} args
   */
  debug (...args) {
    if (this.level > Logger.levels.debug) return
    const formatted = this.#formatter(Logger.color.blue('debug'), this, {}, ...args)
    console.log(...formatted)
    Logger.#writeToSinks(...formatted)
  }

  /**
   * Log an info message
   * @param {...any} args
   */
  info (...args) {
    if (this.level > Logger.levels.info) return
    const formatted = this.#formatter(Logger.color.cyan('info'), this, {}, ...args)
    console.info(...formatted)
    Logger.#writeToSinks(...formatted)
  }

  /**
   * Log a warn message
   * @param {...any} args
   */
  warn (...args) {
    if (this.level > Logger.levels.warn) return
    const formatted = this.#formatter(Logger.color.yellow('warn'), this, { caller: this.#getCallerFile() }, ...args)
    console.warn(...formatted)
    Logger.#writeToSinks(...formatted)
  }

  /**
   * Log an error message
   * @param {...any} args
   */
  error (...args) {
    if (this.level > Logger.levels.error) return
    const formatted = this.#formatter(Logger.color.red('error'), this, {}, ...args)
    console.error(...formatted)
    Logger.#writeToSinks(...formatted)
  }

  /**
   * Log some data without
   * applying a formatter
   * @param {...any} args
   */
  raw (...args) {
    console.log(...args)
    Logger.#writeToSinks(...args)
  }

  /**
   * @private
   * Get the caller file
   * of the function
   *
   * This is useful for debugging
   *
   * @returns { String }
   */
  #getCallerFile () {
    const original = Error.prepareStackTrace
    let callerFile

    try {
      const err = new Error()

      if (!err.stack) {
        return
      }

      Error.prepareStackTrace = function (_, stack) {
        return stack
      }

      const currentFile = err.stack.shift().getFileName()

      while (err.stack.length) {
        callerFile = err.stack.shift().getFileName()
        if (currentFile !== callerFile) {
          break
        }
      }
    } catch (_) {}

    Error.prepareStackTrace = original
    return callerFile
  }

  /**
   * Create a new logger
   * @param { Object.<String, any> } meta Any additional data to make
   *                                      available to the logger
   * @param { Number } level The log level to use for this specific logger,
   *                         will default to the LOG_LEVEL env variable or 'debug'
   * @param { (String, Logger, ...any) => any[] } formatter An optional formatter function
   */
  constructor (
    meta = {},
    level,
    formatter = defaultFormatter
  ) {
    /**
     * Metadata for
     * this logger
     * @type {{
     *  name: String
     * }}
     */
    this.meta = meta

    /**
     * This logger's level,
     * changing this value will
     * change the type of future
     * messages being logged
     */
    this.level = level

    this.#formatter = formatter
  }

  get level () {
    return this._level ?? Logger.levels[Logger.#level]
  }

  set level (level) {
    this._level = level
  }
}

module.exports = Logger
