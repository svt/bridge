const DIController = require('../../shared/DIController')
const DIBase = require('../../shared/DIBase')

class SRequestDispatcher extends DIBase {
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
   * @param { Object } request
   * @param { string } request.command
   * @param { any[] } [request.args]
   * @param { string } [request.token]
   * @param { Object } [request.context] Trusted caller identity and response handlers provided by the transport
   * @returns { Promise.<void> }
   */
  async dispatch ({ command, args = [], token, context = {} }) {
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
        this.props.SCommands.registerCommand(id, (...result) => {
          if (typeof reply === 'function') {
            reply(id, ...result)
          }
        }, metadata, context.callerId)
        return
      }

      /*
      Event callbacks run later,
      so pass their owner's id for policy checks and cleanup
      */
      const dispatchedArgs = command === 'events.triggerCommand'
        ? [...args, context.callerId]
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
