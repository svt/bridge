const DIController = require('../../shared/DIController')
const DIBase = require('../../shared/DIBase')

/**
 * Get the public context of a request
 * to forward to handlers of said request
 *
 * It contains a subset of data from the
 * context provided by entry points
 * (i.e. the WebSocket handler or plugin worker)
 *
 * @param { DispatchRequest } request
 * @returns { DispatchRequestPublicContext }
 */
function getPublicContext (request) {
  if (!request?.caller || typeof request.caller !== 'object') {
    return {}
  }

  const { instanceId, type, id, name } = request.caller
  return {
    caller: {
      ...(instanceId != null && { instanceId }),
      ...(type != null && { type }),
      ...(id != null && { id }),
      ...(name != null && { name })
    }
  }
}

/**
 * @typedef {{
 *   command: string,
 *   args?: any[],
 *   token?: string,
 *   context?: Object
 * }} DispatchRequest
 *
 * @typedef {{
 *  caller?: {
 *    instanceId?: string
 *    name?: string
 *    type?: string
 *    id?: string
 *  }
 * }} DispatchRequestPublicContext
 */
class SRequestDispatcher extends DIBase {
  #requestQueues = new Map()

  /**
   * This is the entry point for commands sent
   * to the Bridge core from other processes,
   * it might be from sockets or plugin workers
   *
   * This function builds a trusted context, then
   * - authorizes the command using SAuth and
   * - executes the command using SCommands
   *
   * A returned promise from this function will
   * resolve when the command has been authorized
   * and the execution handler is called,
   * not when execution finishes, as that is the
   * job of the callback function
   *
   * @param { DispatchRequest }
   *
   * The request context contains trusted caller identity
   * and response handlers provided by the transport
   *
   * The dispatch function queues requests
   * until a caller instance ID is specified as it's
   * needed for authorization
   *
   * @returns { Promise.<void> }
   */
  async dispatch (request) {
    const instanceId = request.context?.caller?.instanceId
    if (typeof instanceId !== 'string') {
      return this.#processRequest(request)
    }

    const previous = this.#requestQueues.get(instanceId) || Promise.resolve()
    const pending = previous
      .catch(() => {})
      .then(() => this.#processRequest(request))

    this.#requestQueues.set(instanceId, pending)

    try {
      return await pending
    } finally {
      if (this.#requestQueues.get(instanceId) === pending) {
        this.#requestQueues.delete(instanceId)
      }
    }
  }

  /**
   * Process a request
   * sent to dispatch
   * @param { DispatchRequest } param0
   * @returns { Promise.<void> }
   */
  async #processRequest ({ command, args = [], token, context = {} }) {
    /*
    Construct a request context,
    used for authorization
    */
    const requestContext = {
      ...context,
      hasReply: this.props.SCommands.isAsyncCommand(command) && typeof args[0] === 'string'
    }

    const reply = context.reply
    try {
      /*
      Policies should see only command arguments,
      not the transaction id added by the transport
      */
      const commandArgs = this.props.SCommands.getCommandArguments(command, args)
      await this.props.SAuth.authorizeCommand(command, commandArgs, token, requestContext)

      if (command === 'commands.registerCommand') {
        /*
        Callback functions cannot cross the transport,
        so keep them here and return results to their owner
        */
        const [id, metadata] = args
        const withContext = metadata?.withContext === true
        const forward = (...result) => {
          if (typeof reply !== 'function') return
          if (withContext) {
            const request = result.shift()
            result.push(getPublicContext(request))
          }
          reply(id, ...result)
        }
        this.props.SCommands.registerCommand(
          id,
          forward,
          metadata,
          context.caller?.instanceId,
          { requiresContext: withContext }
        )
        return
      }

      /*
      Event callbacks run later,
      so pass their owner's id for policy checks and cleanup
      */
      const dispatchedArgs = command === 'events.triggerCommand'
        ? [...args, context.caller?.instanceId]
        : args

      this.props.SCommands.executeCommandWithContext(
        { ...requestContext, reply },
        command,
        ...dispatchedArgs
      )
    } catch (err) {
      /*
      Async callers are waiting on a transaction,
      so return errors through it to reject their pending promise
      */
      if (requestContext.hasReply && typeof reply === 'function') {
        reply(args[0], undefined, {
          message: err.message,
          code: err.code,
          stack: err.stack
        })
        return
      }

      /*
      Without a transaction,
      let the transport report the error
      */
      if (typeof context.onError === 'function') {
        context.onError(err)
        return
      }

      throw err
    }
  }
}

DIController.main.register('SRequestDispatcher', SRequestDispatcher, [
  'SAuth',
  'SCommands'
])
