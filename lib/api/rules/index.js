const { should } = require('node-policy-agent')
const scope = require('./scope')
const deny = require('./deny')

module.exports = [
  [
    should.matchRegex('$input.command', /^commands\.removeCommand$/),
    input => {
      if (typeof input.caller?.instanceId !== 'string' ||
        (input.targetCommand.exists && input.targetCommand.owner !== input.caller.instanceId)) {
        return deny('COMMAND_ACCESS_DENIED', 'Command removal is not authorized')()
      }
      return true
    }
  ],

  [
    should.matchRegex('$input.command', /^commands\.removeAllByOwner$/),
    input => {
      if (typeof input.caller?.instanceId !== 'string' || input.args?.[0] !== input.caller.instanceId) {
        return deny('COMMAND_ACCESS_DENIED', 'Command removal is not authorized')()
      }
      return true
    }
  ],

  [
    should.matchRegex('$input.command', /^events\.triggerCommand$/),
    input => {
      const command = input.args?.[1]
      if (typeof command !== 'string' || typeof input.caller?.instanceId !== 'string' ||
        !input.targetCommand.exists || input.targetCommand.owner !== input.caller.instanceId || input.targetCommand.requiresContext ||
        ['commands.registerCommand', 'commands.removeCommand', 'commands.removeAllByOwner'].includes(command)) {
        return deny('COMMAND_ACCESS_DENIED', 'Indirect command execution is not authorized')()
      }
      return true
    }
  ],

  /*
  Allow all commands beginning with 'logger.' if
  the client is authorized for scope api:logger.*
  */
  [
    should.matchRegex('$input.command', /^logger\..+$/),
    scope.require('api:logger.*')
  ],

  [
    should.matchRegex('$input.command', /^secrets\./),
    input => {
      const operations = ['secrets.get', 'secrets.set', 'secrets.delete']
      if (!input.requestContext?.hasReply || !operations.includes(input.command) || input.caller?.type !== 'plugin' ||
        typeof input.caller?.name !== 'string' || !input.caller.name ||
        typeof input.args?.[0] !== 'string' || !input.args[0]) {
        return deny('SECRET_ACCESS_DENIED', 'Secret access is not authorized')()
      }
      return true
    }
  ],

  /*
  Allow window.close, window.toggleMaximize and window.minimize
  only if the client has scope api:window.* and its token
  is signed with the subject set to the id of the window
  it tries to modify
  */
  [
    should.matchRegex('$input.command', /^window\.(close|toggleMaximize|minimize)/),
    scope.require('api:window.*'),
    /*
    Verify that the sub-field of the context
    matches the first argument of the command,
    which is the id of the window to act on
    */
    input => {
      if (input?.context?.sub !== input.args[0]) {
        return deny('INCORRECT_SUBJECT', 'The context subject is not authorized for this operation')()
      }
      return true
    }
  ],

  /*
  Allow all commands beginning with 'window.' if
  the client is authorized for scope api:window.*
  */
  [
    should.matchRegex('$input.command', /^window\..+$/),
    scope.require('api:window.*')
  ],

  /*
  Allow all commands by default
  */
  [
    () => true
  ]
]
