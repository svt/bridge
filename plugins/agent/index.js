// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

const bridge = require('bridge')
const { randomUUID } = require('crypto')

const Agent = require('./lib/Agent')
const Server = require('./lib/Server')
const SessionManager = require('./lib/SessionManager')

const registerTools = require('./lib/tools')

const CustomModel = require('./lib/models/CustomModel')
const OpenAIModel = require('./lib/models/OpenAIModel')
const AnthropicModel = require('./lib/models/AnthropicModel')

const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js')

const manifest = require('./package.json')
const assets = require('../../assets.json')

/**
 * @typedef {{
 *  text: string
 * }} UserQuery
 */

const MODELS = {
  openai: OpenAIModel,
  anthropic: AnthropicModel,
  custom: CustomModel
}

const SETTINGS_STATE_PATH = '_userDefaults.bridge-plugin-agent.settings'
const API_KEY_SECRET = 'apiKey'

const LEGAL_TOAST = 'Enabling AI models or third-party MCP services allows them to access the content of the workspaces you use with the agent. Read more below.'

const CHAT_HISTORY_MAX_LENGTH = 100

let model
const settings = {
  provider: 'openai',
  model: undefined,
  apiKey: undefined,
  baseUrl: undefined
}

/**
 * Create a model using a snapshot
 * of the current agent settings
 * @returns { Promise.<Object> }
 */
async function createSessionModel () {
  const sessionSettings = { ...settings }
  const ModelClass = MODELS[sessionSettings.provider]
  const sessionModel = new ModelClass()
  await sessionModel.initialize({
    model: sessionSettings.model,
    [sessionSettings.provider]: {
      apiKey: sessionSettings.apiKey,
      baseUrl: sessionSettings.baseUrl
    }
  })
  return sessionModel
}

/**
 * Connect Bridge tools
 * to a session agent
 * @param { Agent } agent
 * @returns { Promise.<void> }
 */
async function connectBridgeTools (agent) {
  const server = new Server()
  registerTools(server, agent)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await server.connect(serverTransport)
  await agent.addClient('bridge', clientTransport)
}

/**
 * A factory function
 * for creating agents
 * and connecting Bridge
 * specific tooling
 *
 * @returns { Agent }
 */
async function agentFactory () {
  if (!model) throw new Error('Agent is not configured')

  const sessionModel = await createSessionModel()
  const agent = new Agent()
  await connectBridgeTools(agent)
  agent.setModel(sessionModel)

  return agent
}

const sessions = new SessionManager(agentFactory)

function serializeSession (session) {
  return {
    id: session.id,
    busy: session.busy,
    title: session.title,
    version: session.version || 0,
    messages: [...session.messages],
    requestId: session.requestId,
    updatedAt: session.updatedAt,
    createdAt: session.createdAt
  }
}

function publishSession (session) {
  if (sessions.get(session.id) !== session) return
  session.updatedAt = Date.now()
  session.version = (session.version || 0) + 1
  bridge.events.emit('agent.session', serializeSession(session))
}

function appendMessage (session, message) {
  session.messages.push({ ...message, id: randomUUID(), sessionId: session.id, requestId: session.requestId })
  if (session.messages.length > CHAT_HISTORY_MAX_LENGTH) session.messages.shift()
  publishSession(session)
}

function requireSession (id) {
  const session = sessions.get(id)
  if (!session) throw new Error('Session not found')
  return session
}

/**
 * Resolve a pending approval and update its message
 * @param { string } sessionId
 * @param { string } approvalId
 * @param { boolean } approved
 */
function respondToApproval (sessionId, approvalId, approved) {
  const session = requireSession(sessionId)
  const pending = session.pendingApproval

  if (!pending || pending.id !== approvalId || typeof approved !== 'boolean') {
    throw new Error('Approval is no longer pending')
  }

  session.pendingApproval = undefined
  const message = session.messages.find(item => item.id === approvalId)
  if (message) message.approved = approved

  publishSession(session)
  pending.resolve(approved)
}

/**
 * Create the callback that records model output and approval requests
 * @param { Object } session Session receiving the model output
 * @param { string } sessionId
 * @returns { (err: Error | null, props?: Object) => Promise<void> | void }
 */
function createQueryCallback (session, sessionId) {
  return (err, props) => {
    if (err) throw err

    if (props?.interactive) {
      return new Promise(resolve => {
        const approvalId = randomUUID()
        session.pendingApproval = { id: approvalId, resolve }
        session.messages.push({
          id: approvalId,
          sessionId,
          requestId: session.requestId,
          type: 'confirm',
          text: props.text
        })
        publishSession(session)
      })
    }

    appendMessage(session, { ...props, type: props?.type || 'agent' })
  }
}

/**
 * Start a query and return its tracking
 * identifiers while it runs
 * @param { string } sessionId
 * @param { string } text
 * @param { string } [requestId]
 * @returns {{ sessionId: string, requestId: string }}
 */
function querySession (sessionId, text, requestId) {
  const session = requireSession(sessionId)
  if (session.busy) throw new Error('A request is already in progress')
  if (typeof text !== 'string' || !text.trim()) throw new Error('A message is required')

  const queryText = text.trim()
  session.busy = true
  session.requestId = requestId || randomUUID()
  const activeRequestId = session.requestId

  if (!session.messages.length) {
    session.title = queryText.slice(0, 60)
  }
  appendMessage(session, { type: 'user', text: queryText })

  const callback = createQueryCallback(session, sessionId)
  Promise.resolve()
    .then(() => session.agent.query({ text: queryText }, callback))
    .catch(err => appendMessage(session, { type: 'error', text: err.message }))
    .finally(() => {
      session.busy = false
      publishSession(session)

      if (sessions.get(sessionId) === session) {
        bridge.events.emit('agent.requestComplete', { sessionId, requestId: activeRequestId })
      }
    })

  return { sessionId, requestId: activeRequestId }
}

async function serveHtml ({ js, css }) {
  return bridge.server.serveString(`
    <html>
      <head>
        <title>Agent</title>
        <base href="/"></base>
        <link rel="stylesheet" href="${bridge.server.uris.STYLE_RESET}" />
        <link rel="stylesheet" href="${css}" />
        <script src="${js}" defer></script>
      </head>
      <body>
        <div id="root"></div>
      </body>
    </html>
  `)
}

exports.activate = async () => {
  const cssPath = `${assets.hash}.${manifest.name}.bundle.css`
  const jsPath = `${assets.hash}.${manifest.name}.bundle.js`
  const htmlPath = await serveHtml({ js: jsPath, css: cssPath })

  bridge.widgets.registerWidget({
    id: 'bridge.plugins.agent',
    name: 'Agent',
    uri: `${htmlPath}?path=chat`,
    description: 'A chat agent',
    supportsFloat: true
  })

  bridge.settings.registerSetting({
    title: '',
    group: 'Agent',
    inputs: [
      {
        type: 'warning',
        description: LEGAL_TOAST
      },
      { type: 'frame', uri: `${htmlPath}?path=settings` }
    ]
  })

  let secretStoreError
  const settingsReady = (async () => {
    const [provider, model, baseUrl] = await Promise.all([
      bridge.state.get(`${SETTINGS_STATE_PATH}.provider`),
      bridge.state.get(`${SETTINGS_STATE_PATH}.model`),
      bridge.state.get(`${SETTINGS_STATE_PATH}.baseUrl`)
    ])

    if (provider) settings.provider = provider
    if (model) settings.model = model
    if (baseUrl !== undefined) settings.baseUrl = baseUrl

    try {
      settings.apiKey = await bridge.secrets.get(API_KEY_SECRET)
    } catch (err) {
      secretStoreError = 'Secure secret storage is unavailable'
    }

    await initializeModel()
  })()

  /*
  Register a command for the settings
  UI to retrieve the current state
  */
  bridge.commands.registerCommand('agent.getSettings', async () => {
    await settingsReady
    return {
      provider: settings.provider,
      model: settings.model,
      baseUrl: settings.baseUrl || '',
      hasKey: !!settings.apiKey,
      secretStoreError
    }
  })

  /**
   * Initialize the model from the
   * current settings if a key and
   * provider are available
   *
   * @returns { Promise<void> }
   */
  async function initializeModel () {
    model = undefined

    const ModelClass = MODELS[settings.provider]
    if (!ModelClass) {
      return
    }

    /*
    Custom provider needs a base URL,
    others need an API key
    */
    if (settings.provider === 'custom') {
      if (!settings.baseUrl) {
        return
      }
    } else if (!settings.apiKey) {
      return
    }

    const initialized = new ModelClass()
    await initialized.initialize({
      model: settings.model,
      [settings.provider]: {
        apiKey: settings.apiKey,
        baseUrl: settings.baseUrl
      }
    })
    model = initialized
  }

  /*
  Register a command for the settings
  UI to update settings and
  re-initialize the model
  */
  bridge.commands.registerCommand('agent.setSettings', async (payload) => {
    await settingsReady

    if (payload.apiKey !== undefined) {
      if (typeof payload.apiKey !== 'string') throw new Error('API key must be a string')
      if (payload.apiKey) {
        await bridge.secrets.set(API_KEY_SECRET, payload.apiKey)
      } else {
        await bridge.secrets.delete(API_KEY_SECRET)
      }
      settings.apiKey = payload.apiKey
      secretStoreError = undefined
    }

    if (payload.provider) {
      settings.provider = payload.provider
    }
    if (payload.model) {
      settings.model = payload.model
    }
    if (payload.baseUrl !== undefined) {
      settings.baseUrl = payload.baseUrl
    }

    await bridge.state.apply(SETTINGS_STATE_PATH, {
      provider: settings.provider,
      model: settings.model,
      baseUrl: settings.baseUrl
    })

    try {
      await initializeModel()
    } finally {
      bridge.state.apply('_agent', { available: true, configured: !!model })
    }
  })

  /*
  Register a command to list available
  models from the current provider,
  requires a valid API key to be set
  */
  bridge.commands.registerCommand('agent.listModels', async () => {
    if (!model) {
      return { models: [] }
    }
    const models = await model.listModels()
    return { models }
  })

  await settingsReady

  bridge.commands.registerCommand('agent.createSession', async () => {
    const session = await sessions.create()
    publishSession(session)
    return serializeSession(session)
  })

  bridge.commands.registerCommand('agent.listSessions', () => {
    return sessions.list().map(serializeSession)
  })

  bridge.commands.registerCommand('agent.getSession', id => {
    return serializeSession(requireSession(id))
  })

  bridge.commands.registerCommand('agent.deleteSession', async id => {
    const removed = await sessions.remove(id)
    if (removed) {
      bridge.events.emit('agent.sessionDeleted', { sessionId: id })
    }
    return removed
  })

  bridge.commands.registerCommand('agent.respond', respondToApproval)
  bridge.commands.registerCommand('agent.query', querySession)
  bridge.state.apply('_agent', { available: true, configured: !!model })
}

exports.deactivate = async () => {
  bridge.state.apply('_agent', { available: false, configured: false })
  await sessions.terminate()
}
