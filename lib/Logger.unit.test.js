jest.mock('./paths', () => ({ logLevel: '' }))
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
    DIController.main.instantiate('SLogger', { SCommands: commands })

    const response = await new Promise(resolve => {
      commands.executeCommandWithContext({ reply: (...args) => resolve(args) }, 'logger.setLevel', 'transaction', 'info')
    })
    expect(response).toEqual(['transaction', undefined])
    expect(fs.readFileSync(filePath, 'utf8')).toBe('info')
    expect(Logger.getLevel()).toBe('info')
    expect(apply).not.toHaveBeenCalled()
  })
})

describe('Logger API errors', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('reports unsupported platforms as an API error', async () => {
    jest.spyOn(platform, 'isElectron').mockReturnValue(false)
    const api = DIController.main.instantiate('SLogger', { SCommands: { registerAsyncCommand: jest.fn() } })

    await expect(api.openDirectory()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'ERR_API_LOGGER_UNSUPPORTED'
    })
  })

  test('reports directory opening failures as an API error', async () => {
    jest.spyOn(platform, 'isElectron').mockReturnValue(true)
    jest.spyOn(fs.promises, 'mkdir').mockResolvedValue()
    electron.shell.openPath.mockResolvedValueOnce('Unable to open directory')
    const api = DIController.main.instantiate('SLogger', { SCommands: { registerAsyncCommand: jest.fn() } })

    await expect(api.openDirectory()).rejects.toMatchObject({
      name: 'ApiError',
      code: 'ERR_API_LOGGER_OPEN_DIRECTORY',
      message: 'Unable to open directory'
    })
  })
})