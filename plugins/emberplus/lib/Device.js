// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

const EventEmitter = require('node:events')
const { EmberClient } = require('emberplus-connection')

const values = require('./values')

const Logger = require('../../../lib/Logger')
const logger = new Logger({ name: 'EmberplusPlugin' })

/*
Ember+ identifiers can't contain
slashes, which makes it a safe delimiter
*/
const PATH_DELIMITER = '/'
const DEFAULT_PORT = 9000

/**
 * @typedef {{
 *  path: String,
 *  label: String,
 *  kind: String,
 *  value: any,
 *  isWritable: Boolean?
 * }} NodeDescription
 */

/**
 * @param { any } node A node from the client's tree
 * @param { String? } parentPath
 * @returns { NodeDescription }
 */
function describeNode (node, parentPath) {
  const { contents } = node
  const name = contents.identifier ?? String(node.number)

  const description = {
    path: parentPath ? `${parentPath}${PATH_DELIMITER}${name}` : name,
    label: contents.description || name,
    kind: contents.type
  }

  if (contents.type === 'PARAMETER') {
    description.value = values.toDisplayValue(contents)
    description.isWritable = contents.access === 'WRITE' || contents.access === 'READ_WRITE'
  }

  return description
}

/**
 * A connection to a single provider, the underlying
 * client reconnects automatically when the connection drops
 *
 * Emits 'status' with a boolean when the connection changes and
 * 'change' with the path, value and previous value of watched parameters
 */
class Device extends EventEmitter {
  #client
  #spec

  /**
   * The last known values of watched
   * parameters, indexed by their paths
   * @type { Map.<String, any> }
   */
  #watched = new Map()

  /**
   * @param {{ host: String, port: (String | Number)? }} spec
   */
  constructor (spec) {
    super()

    this.#spec = spec
    this.#client = new EmberClient(spec.host, Number(spec.port) || DEFAULT_PORT)

    this.#client.on('connected', () => this.emit('status', true))
    this.#client.on('disconnected', () => {
      this.#watched.clear()
      this.emit('status', false)
    })
    this.#client.on('error', err => logger.debug('Connection error', err?.message))

    this.#client.connect().catch(err => logger.debug('Failed to connect', err?.message))
  }

  /**
   * @param {{ host: String, port: (String | Number)? }} spec
   * @returns { Boolean }
   */
  hasSameAddress (spec) {
    return this.#spec.host === spec.host && this.#spec.port === spec.port
  }

  close () {
    this.#client.discard()
  }

  #assertConnected () {
    if (!this.#client.connected) {
      throw new Error('Device is not connected')
    }
  }

  async #loadRoot () {
    if (Object.keys(this.#client.tree).length > 0) {
      return
    }
    const request = await this.#client.getDirectory(this.#client.tree)
    await request.response
  }

  async #getNode (path) {
    if (!path) {
      throw new Error('No parameter selected')
    }
    this.#assertConnected()
    await this.#loadRoot()

    const node = await this.#client.getElementByPath(path, undefined, PATH_DELIMITER)
    if (!node) {
      throw new Error(`No node found at '${path}'`)
    }
    return node
  }

  async #getParameter (path) {
    const node = await this.#getNode(path)
    if (node.contents.type !== 'PARAMETER') {
      throw new Error(`'${path}' is not a parameter`)
    }
    return node
  }

  /**
   * Get the children of a node,
   * or the root nodes if no path is provided
   * @param { String? } path
   * @returns { Promise.<NodeDescription[]> }
   */
  async getChildren (path) {
    this.#assertConnected()

    let children
    if (path) {
      const node = await this.#getNode(path)
      if (!node.children) {
        const request = await this.#client.getDirectory(node)
        await request.response
      }
      children = node.children
    } else {
      await this.#loadRoot()
      children = this.#client.tree
    }

    return Object.values(children || {}).map(child => describeNode(child, path))
  }

  /**
   * @param { String } path
   * @param { any } input The value as entered by a user
   */
  async write (path, input) {
    const node = await this.#getParameter(path)
    if (!describeNode(node).isWritable) {
      throw new Error(`'${path}' is read only`)
    }

    const request = await this.#client.setValue(node, values.parseValue(node.contents, input))
    await request.response
  }

  /**
   * Start emitting changes for a parameter,
   * calling this for a watched path does nothing
   * @param { String } path
   */
  async watch (path) {
    if (!this.#client.connected || this.#watched.has(path)) {
      return
    }
    this.#watched.set(path, undefined)

    try {
      const node = await this.#getParameter(path)
      this.#watched.set(path, values.toDisplayValue(node.contents))

      await this.#client.getElementByPath(path, ({ contents }) => {
        const previous = this.#watched.get(path)
        const value = values.toDisplayValue(contents)

        this.#watched.set(path, value)
        if (previous !== undefined && previous !== value) {
          this.emit('change', path, value, previous)
        }
      }, PATH_DELIMITER)
    } catch (err) {
      /* Forget the path so that it's retried */
      this.#watched.delete(path)
      logger.debug('Failed to watch parameter', path, err.message)
    }
  }
}

module.exports = Device
