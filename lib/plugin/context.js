// SPDX-FileCopyrightText: 2022 Sveriges Television AB
//
// SPDX-License-Identifier: MIT

const uuid = require('uuid')

const path = require('path')
const { Worker } = require('worker_threads')

const Logger = require('../Logger')
const logger = new Logger({ name: 'PluginContext' })

const WorkerError = require('../error/WorkerError')

/**
 * The path to the script which will
 * bootstrap the plugin in the worker
 * thread
 *
 * Must be relative to
 * the working directory
 *
 * @type { String }
 */
const WORKER_ENTRYPOINT_PATH = path.join(__dirname, './worker.js')

/**
 * Initialize a new context for a
 * plugin from its manifest
 * @param { PluginManifest } manifest
 * @returns { PluginContext }
 */
function factory (workspace, manifest) {
  /**
   * @type { PluginContext }
   */
  const ctx = {
    id: uuid.v4(),
    version: process.env.npm_package_version,
    manifest,
    workspace
  }

  /**
   * Activate the plugin
   * in a worker thread
   */
  function activate () {
    function handleError (err) {
      /*
      Show worker errors as messages in the UI
      */
      if (err.code === new WorkerError().code) {
        workspace.api.messages.createWarningMessage({
          text: `${manifest.name}: ${err.message}`
        })
        logger.warn('Worker exited due to error', err)
        return
      }
      throw err
    }

    try {
      ctx.worker = new Worker(WORKER_ENTRYPOINT_PATH, {
        workerData: {
          manifest
        }
      })
    } catch (err) {
      logger.error('Fatal error when setting up', manifest?.name)
      handleError(err)
    }

    ctx.worker.on('exit', () => {
      /*
      Clear all commands registered
      by this context
      */
      ctx.workspace.api.commands.removeAllByOwner(ctx.id)
    })

    ctx.worker.on('error', err => {
      handleError(err)
    })

    /*
    Handle messages from the worker and overwrite the
    registerCommand function in order to provide a handler
    function that always sends the response to this worker
    */
    let messageQueue = Promise.resolve()

    async function handleMessage (msg) {
      if (typeof msg.command !== 'string' || !msg.command) {
        return
      }

      const commands = ctx.workspace.api.commands
      const requestContext = {
        callerId: ctx.id,
        principal: { type: 'plugin', name: manifest.name },
        hasReply: commands.isAsyncCommand(msg.command) && typeof msg.args?.[0] === 'string'
      }
      const reply = (transaction, ...args) => ctx.worker.postMessage({ command: transaction, args })
      const replyError = err => {
        const error = { message: err.message, code: err.code }
        if (commands.isAsyncCommand(msg.command) && typeof msg.args?.[0] === 'string') {
          reply(msg.args[0], undefined, error)
        } else {
          ctx.worker.postMessage({ error })
        }
      }

      /*
      Authorize the command
      before executing
      */
      try {
        const args = commands.getCommandArguments(msg.command, msg.args)
        const authorized = await ctx.workspace.api.auth.authorizeCommand(msg.command, args, msg?.headers?.authentication, requestContext)
        if (!authorized) {
          logger.warn('Unauthorized', msg.command)
          return
        }
      } catch (err) {
        logger.warn('Unauthorized', msg.command, err.message)
        replyError(err)
        return
      }

      try {
        if (msg.command === 'commands.registerCommand') {
        /**
         * msg.args will be an array of arguments
         * where the first argument is the identifier
         * of the command to call
         *
         * See the implementation of
         * the original registerCommand
         * function
         *
         * @see /lib/api/index.js
         */
          commands.registerCommand(msg.args[0], (...args) => {
            ctx.worker.postMessage({ command: msg.args[0], args })
          }, msg.args[1], ctx.id)
          return
        }

        const args = msg.command === 'events.triggerCommand'
          ? [...(msg.args || []), ctx.id]
          : (msg.args || [])
        commands.executeCommandWithContext({ ...requestContext, reply }, msg.command, ...args)
      } catch (err) {
        replyError(err)
      }
    }

    ctx.worker.on('message', msg => {
      messageQueue = messageQueue
        .then(() => handleMessage(msg))
        .catch(err => logger.warn('Failed to handle plugin message', err.message))
    })
  }
  ctx.activate = activate

  /**
   * Deactivate the context by
   * terminating the worker thread
   */
  function deactivate () {
    ctx.worker.terminate()
      .catch(err => {
        logger.error('Unable to terminate worker', err)
      })
  }
  ctx.deactivate = deactivate

  /**
   * Apply another object to the context
   * in order to add functionality
   *
   * This is a helper function for
   * following the compose pattern
   * @param { Object } obj
   */
  function apply (obj) {
    Object.assign(ctx, obj)
  }
  ctx.apply = apply

  return ctx
}

exports.factory = factory
