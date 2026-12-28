jest.mock('./paths', () => ({ logLevel: '', logs: '' }))
jest.mock('electron', () => ({ shell: { openPath: jest.fn() } }))

require('./api/SCommands')
require('./api/SLogger')

const Logger = require('./Logger')
const logging = require('./logging')
const paths = require('./paths')
const UserDefaults = require('./UserDefaults')
const platform = require('./platform')
const electron = require('electron')
const DIController = require('../shared/DIController')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { EventEmitter } = require('node:events')
const FileStreamRotator = require('file-stream-rotator')

describe('Logger levels', () => {
  afterEach(() => {
    Logger.setLevel('debug')
    jest.restoreAllMocks()
  })

  test('updates existing loggers while preserving explicit levels', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {})
    const shared = new Logger({ name: 'shared' })
    const overridden = new Logger({ name: 'override' }, Logger.levels.debug)

    Logger.setLevel('error')
    shared.debug('hidden')
    overridden.debug('visible')

    expect(log).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledWith(expect.any(String), 'visible')
  })

  test('rejects invalid levels', () => {
    expect(() => Logger.setLevel('invalid')).toThrow('Invalid log level')
    expect(() => Logger.setLevel(['debug'])).toThrow('Invalid log level')
  })
})

describe('Logger sinks', () => {
  test('rejects a sink that is not a function', () => {
    expect(() => Logger.addSink(undefined)).toThrow('Log sink must be a function')
  })

  test('sends messages to multiple sinks and removes them independently', () => {
    jest.spyOn(console, 'info').mockImplementation(() => {})
    jest.spyOn(console, 'log').mockImplementation(() => {})
    const first = jest.fn()
    const second = jest.fn()
    const removeFirst = Logger.addSink(first)
    const removeSecond = Logger.addSink(second)
    const logger = new Logger({ name: 'test' })

    try {
      logger.info('message')
      expect(first).toHaveBeenCalledWith(expect.any(String), 'message')
      expect(second).toHaveBeenCalledWith(expect.any(String), 'message')

      removeFirst()
      logger.raw('raw message')
      expect(first).toHaveBeenCalledTimes(1)
      expect(second).toHaveBeenLastCalledWith('raw message')
    } finally {
      removeFirst()
      removeSecond()
      jest.restoreAllMocks()
    }
  })

  test('closing the file logger leaves other sinks active', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-logs-'))
    const sink = jest.fn()
    const removeSink = Logger.addSink(sink)
    jest.spyOn(console, 'info').mockImplementation(() => {})
    Logger.setLevel('debug')

    try {
      logging.initialize(directory)
      Logger.info('before close')
      await logging.close()
      Logger.info('after close')

      const logFile = fs.readdirSync(directory).find(file => file.endsWith('.log'))
      const contents = fs.readFileSync(path.join(directory, logFile), 'utf8')
      expect(contents).toContain('before close')
      expect(contents).not.toContain('after close')
      expect(sink).toHaveBeenCalledTimes(2)
    } finally {
      await logging.close()
      removeSink()
      Logger.setLevel('debug')
      jest.restoreAllMocks()
      fs.rmSync(directory, { recursive: true, force: true })
    }
  })

  test('a file error removes only the file sink', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-logs-'))
    const stream = new EventEmitter()
    stream.write = jest.fn()
    stream.end = () => stream.emit('close')
    jest.spyOn(FileStreamRotator, 'getStream').mockReturnValue(stream)
    jest.spyOn(console, 'info').mockImplementation(() => {})
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const sink = jest.fn()
    const removeSink = Logger.addSink(sink)
    Logger.setLevel('debug')

    try {
      logging.initialize(directory)
      stream.emit('error', new Error('disk error'))
      Logger.info('message')
      expect(sink).toHaveBeenCalledWith(expect.any(String), 'message')
      expect(stream.write).not.toHaveBeenCalled()
    } finally {
      await logging.close()
      removeSink()
      Logger.setLevel('debug')
      jest.restoreAllMocks()
      fs.rmSync(directory, { recursive: true, force: true })
    }
  })

  test('clearing does not restart a disabled file sink', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-logs-'))
    const stream = new EventEmitter()
    stream.write = jest.fn()
    stream.end = () => stream.emit('close')
    const getStream = jest.spyOn(FileStreamRotator, 'getStream').mockReturnValue(stream)
    jest.spyOn(console, 'error').mockImplementation(() => {})

    try {
      logging.initialize(directory)
      stream.emit('error', new Error('disk error'))
      await logging.clear(directory)
      expect(getStream).toHaveBeenCalledTimes(1)
    } finally {
      await logging.close()
      jest.restoreAllMocks()
      fs.rmSync(directory, { recursive: true, force: true })
    }
  })

  test('clears closed and active log files and resumes logging', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-logs-'))
    jest.spyOn(console, 'info').mockImplementation(() => {})
    Logger.setLevel('debug')

    try {
      fs.writeFileSync(path.join(directory, 'other.log'), 'keep')
      logging.initialize(directory)
      Logger.info('before clear')
      await logging.clear(directory)
      Logger.info('after clear')
      await logging.close()

      const logFiles = fs.readdirSync(directory).filter(file => /^bridge\.\d+\.log$/.test(file))
      const contents = logFiles.map(file => fs.readFileSync(path.join(directory, file), 'utf8')).join('')
      expect(contents).not.toContain('before clear')
      expect(contents).toContain('after clear')
      expect(fs.readFileSync(path.join(directory, 'other.log'), 'utf8')).toBe('keep')
    } finally {
      await logging.close()
      Logger.setLevel('debug')
      jest.restoreAllMocks()
      fs.rmSync(directory, { recursive: true, force: true })
    }
  })

  test('does not restart file logging if shutdown begins during clearing', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-logs-'))
    const readdir = fs.promises.readdir.bind(fs.promises)
    let startClear
    let continueClear
    const started = new Promise(resolve => { startClear = resolve })
    const proceed = new Promise(resolve => { continueClear = resolve })
    jest.spyOn(fs.promises, 'readdir').mockImplementation(async (...args) => {
      startClear()
      await proceed
      return readdir(...args)
    })
    jest.spyOn(console, 'info').mockImplementation(() => {})

    try {
      logging.initialize(directory)
      Logger.info('before clear')
      const clearing = logging.clear(directory)
      expect(logging.clear(directory)).toBe(clearing)
      await started
      const shutdown = logging.close()
      continueClear()
      await Promise.all([clearing, shutdown])
      Logger.info('after shutdown')

      expect(fs.readdirSync(directory).filter(file => /^bridge\.\d+\.log$/.test(file))).toEqual([])
    } finally {
      continueClear()
      await logging.close()
      jest.restoreAllMocks()
      fs.rmSync(directory, { recursive: true, force: true })
    }
  })
})

describe('Persisted log level', () => {
  let directory
  let filePath
  let originalLevel

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-log-level-'))
    filePath = path.join(directory, 'log-level')
    paths.logLevel = filePath
    originalLevel = process.env.LOG_LEVEL
    delete process.env.LOG_LEVEL
  })

  afterEach(() => {
    if (originalLevel === undefined) delete process.env.LOG_LEVEL
    else process.env.LOG_LEVEL = originalLevel
    Logger.setLevel('debug')
    jest.restoreAllMocks()
    fs.rmSync(directory, { recursive: true, force: true })
  })

  test('saves and restores the level', () => {
    logging.setLevel('warn', filePath)
    expect(fs.readFileSync(filePath, 'utf8')).toBe('warn')
    Logger.setLevel('debug')
    logging.configureLevel(filePath)
    expect(Logger.getLevel()).toBe('warn')
  })

  test('gives LOG_LEVEL precedence at startup', () => {
    fs.writeFileSync(filePath, 'warn')
    process.env.LOG_LEVEL = 'error'
    logging.configureLevel(filePath)
    expect(Logger.getLevel()).toBe('error')
  })

  test('leaves the current level unchanged when saving fails', () => {
    fs.writeFileSync(filePath, 'debug')
    jest.spyOn(fs, 'renameSync').mockImplementation(() => { throw new Error('disk error') })
    expect(() => logging.setLevel('warn', filePath)).toThrow('disk error')
    expect(Logger.getLevel()).toBe('debug')
    expect(fs.readFileSync(filePath, 'utf8')).toBe('debug')
    expect(fs.readdirSync(directory)).toEqual(['log-level'])
  })

  test('rejects invalid levels without writing a file', () => {
    expect(() => logging.setLevel('invalid', filePath)).toThrow('Invalid log level')
    expect(fs.existsSync(filePath)).toBe(false)
  })

  test('uses the default for a missing or invalid file', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    logging.configureLevel(filePath)
    expect(Logger.getLevel()).toBe('debug')
    fs.writeFileSync(filePath, 'invalid')
    logging.configureLevel(filePath)
    expect(Logger.getLevel()).toBe('debug')
  })

  test('the logger command persists without updating user defaults', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {})
    const apply = jest.spyOn(UserDefaults, 'apply')
    const commands = DIController.main.instantiate('SCommands', { Workspace: {} })
    DIController.main.instantiate('SLogger', { SCommands: commands, SMessages: { createTextMessage: jest.fn() } })

    expect(commands.listCommands()).toContainEqual(expect.objectContaining({ id: 'logger.setLogLevel' }))
    const response = await new Promise(resolve => {
      commands.executeCommandWithContext({ reply: (...args) => resolve(args) }, 'logger.setLogLevel', 'transaction', 'info')
    })
    expect(response).toEqual(['transaction', undefined])
    expect(fs.readFileSync(filePath, 'utf8')).toBe('info')
    expect(Logger.getLevel()).toBe('info')
    expect(apply).not.toHaveBeenCalled()
  })

  test('the logger command returns the current log level', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {})
    const commands = DIController.main.instantiate('SCommands', { Workspace: {} })
    DIController.main.instantiate('SLogger', { SCommands: commands, SMessages: { createTextMessage: jest.fn() } })
    Logger.setLevel('warn')

    expect(commands.listCommands()).toContainEqual(expect.objectContaining({ id: 'logger.getLogLevel' }))
    const response = await new Promise(resolve => {
      commands.executeCommandWithContext({ reply: (...args) => resolve(args) }, 'logger.getLogLevel', 'transaction')
    })
    expect(response).toEqual(['transaction', 'warn'])
  })
})

describe('Logger API errors', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('reports unsupported platforms as an API error', async () => {
    jest.spyOn(platform, 'isElectron').mockReturnValue(false)
    const api = DIController.main.instantiate('SLogger', { SCommands: { registerAsyncCommand: jest.fn() }, SMessages: { createTextMessage: jest.fn() } })

    await expect(api.openDirectory()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'ERR_API_LOGGER_UNSUPPORTED'
    })
  })

  test('reports directory opening failures as an API error', async () => {
    jest.spyOn(platform, 'isElectron').mockReturnValue(true)
    jest.spyOn(fs.promises, 'mkdir').mockResolvedValue()
    electron.shell.openPath.mockResolvedValueOnce('Unable to open directory')
    const api = DIController.main.instantiate('SLogger', { SCommands: { registerAsyncCommand: jest.fn() }, SMessages: { createTextMessage: jest.fn() } })

    await expect(api.openDirectory()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'ERR_API_LOGGER_OPEN_DIRECTORY',
      message: 'Unable to open directory'
    })
  })
})

describe('Logger size command', () => {
  let directory
  let commands
  let serverMessages

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-logs-'))
    paths.logs = directory
    jest.spyOn(console, 'log').mockImplementation(() => {})
    commands = DIController.main.instantiate('SCommands', { Workspace: {} })
    serverMessages = { createTextMessage: jest.fn() }
    DIController.main.instantiate('SLogger', { SCommands: commands, SMessages: serverMessages })
  })

  afterEach(async () => {
    await logging.close()
    jest.restoreAllMocks()
    fs.rmSync(directory, { recursive: true, force: true })
  })

  test('exposes the total size of log files in bytes', async () => {
    fs.writeFileSync(path.join(directory, 'bridge.0.log'), 'one')
    fs.writeFileSync(path.join(directory, 'bridge.1.log'), 'four')
    fs.writeFileSync(path.join(directory, 'audit.json'), 'ignored')
    fs.writeFileSync(path.join(directory, 'other.log'), 'ignored')
    fs.mkdirSync(path.join(directory, 'bridge.2.log'))

    expect(commands.listCommands()).toContainEqual(expect.objectContaining({ id: 'logger.getLogSize' }))
    const response = await new Promise(resolve => {
      commands.executeCommandWithContext({ reply: (...args) => resolve(args) }, 'logger.getLogSize', 'transaction')
    })
    expect(response).toEqual(['transaction', 7])
  })

  test('returns zero when the log directory does not exist', async () => {
    paths.logs = path.join(directory, 'missing')
    const response = await new Promise(resolve => {
      commands.executeCommandWithContext({ reply: (...args) => resolve(args) }, 'logger.getLogSize', 'transaction')
    })
    expect(response).toEqual(['transaction', 0])
  })

  test('ignores a log file removed during size calculation', async () => {
    fs.writeFileSync(path.join(directory, 'bridge.0.log'), 'one')
    fs.writeFileSync(path.join(directory, 'bridge.1.log'), 'removed')
    const lstat = fs.promises.lstat.bind(fs.promises)
    jest.spyOn(fs.promises, 'lstat').mockImplementation(file => {
      if (file.endsWith('bridge.1.log')) {
        return Promise.reject(Object.assign(new Error('File removed'), { code: 'ENOENT' }))
      }
      return lstat(file)
    })

    const response = await new Promise(resolve => {
      commands.executeCommandWithContext({ reply: (...args) => resolve(args) }, 'logger.getLogSize', 'transaction')
    })
    expect(response).toEqual(['transaction', 3])
  })

  test('reports log size failures as an API error', async () => {
    jest.spyOn(fs.promises, 'readdir').mockRejectedValue(Object.assign(new Error('Permission denied'), { code: 'EACCES' }))
    const api = DIController.main.instantiate('SLogger', { SCommands: { registerAsyncCommand: jest.fn() }, SMessages: serverMessages })

    await expect(api.getSize()).rejects.toMatchObject({ name: 'ApiError', code: 'ERR_API_LOGGER_SIZE' })
  })

  test('exposes a command to clear log files', async () => {
    fs.writeFileSync(path.join(directory, 'bridge.0.log'), 'old logs')
    fs.writeFileSync(path.join(directory, 'other.log'), 'keep')
    logging.initialize(directory)

    expect(commands.listCommands()).toContainEqual(expect.objectContaining({ id: 'logger.clearLogs' }))
    const response = await new Promise(resolve => {
      commands.executeCommandWithContext({ reply: (...args) => resolve(args) }, 'logger.clearLogs', 'transaction')
    })
    expect(response).toEqual(['transaction', undefined])
    expect(serverMessages.createTextMessage).toHaveBeenCalledWith({ text: 'Cleared application log files', force: true })
    expect(fs.readFileSync(path.join(directory, 'other.log'), 'utf8')).toBe('keep')
    const files = fs.readdirSync(directory).filter(file => /^bridge\.\d+\.log$/.test(file))
    expect(files.every(file => fs.statSync(path.join(directory, file)).size === 0)).toBe(true)
  })

  test('reports clearing failures as an API error and resumes logging', async () => {
    jest.spyOn(console, 'info').mockImplementation(() => {})
    fs.writeFileSync(path.join(directory, 'bridge.0.log'), 'old logs')
    logging.initialize(directory)
    jest.spyOn(fs.promises, 'unlink').mockRejectedValue(Object.assign(new Error('Permission denied'), { code: 'EACCES' }))
    const api = DIController.main.instantiate('SLogger', { SCommands: { registerAsyncCommand: jest.fn() }, SMessages: serverMessages })

    await expect(api.clear()).rejects.toMatchObject({ name: 'ApiError', code: 'ERR_API_LOGGER_CLEAR' })
    Logger.info('logging resumed')
    await logging.close()
    const logFiles = fs.readdirSync(directory).filter(file => /^bridge\.\d+\.log$/.test(file))
    const contents = logFiles.map(file => fs.readFileSync(path.join(directory, file), 'utf8')).join('')
    expect(contents).toContain('logging resumed')
  })
})