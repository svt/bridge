import React from 'react'
import { v4 as uuidv4 } from 'uuid'

import * as api from '../../api'
import { LocalContext } from '../../localContext'
import { Frame } from '../Frame'
import { Icon } from '../Icon'

const COMMAND_TIMEOUT_MS = 10000

function execute (bridge, command, ...args) {
  let timeout
  return Promise.race([
    bridge.commands.executeCommand(command, ...args),
    new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Agent is unavailable')), COMMAND_TIMEOUT_MS)
    })
  ]).finally(() => clearTimeout(timeout))
}

export function AgentChat ({ initialSessionId, initialMessage, widgetUri, open, onSession, onBack, onClose, onThinkingChange }) {
  const [local] = React.useContext(LocalContext)
  const [session, setSession] = React.useState()
  const [frameApi, setFrameApi] = React.useState()
  const [input, setInput] = React.useState('')
  const [error, setError] = React.useState('')
  const [sending, setSending] = React.useState(false)
  const sessionIdRef = React.useRef(initialSessionId)
  const sendingRef = React.useRef(false)
  const bridgeRef = React.useRef()
  const inputRef = React.useRef()
  const startedRef = React.useRef(false)
  const frameId = React.useRef(uuidv4()).current
  const sendRef = React.useRef()

  function applySession (next) {
    if (next.id !== sessionIdRef.current) return
    setSession(current => current?.id === next.id && current.version > next.version ? current : next)
  }

  async function send (text) {
    if (!text?.trim() || sendingRef.current || session?.busy) return
    sendingRef.current = true
    setSending(true)
    setError('')
    try {
      const bridge = bridgeRef.current || await api.load()
      let sessionId = sessionIdRef.current
      if (!sessionId) {
        const created = await execute(bridge, 'agent.createSession')
        sessionId = created.id
        sessionIdRef.current = sessionId
        onSession(sessionId)
        applySession(created)
      }
      await execute(bridge, 'agent.query', { sessionId, text: text.trim() })
      applySession(await execute(bridge, 'agent.getSession', sessionId))
      setInput('')
    } catch (err) {
      setError(err.message)
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }
  sendRef.current = send

  React.useEffect(() => {
    let active = true
    let bridge
    const subscriptions = []
    function onSessionUpdate (next) {
      if (active) applySession(next)
    }
    function onDeleted ({ sessionId }) {
      if (active && sessionId === sessionIdRef.current) {
        sessionIdRef.current = undefined
        onSession(undefined)
        setSession(undefined)
        setError('This session was deleted')
      }
    }
    function onFrameSend (event) {
      if (event?.frameId === frameId) sendRef.current(event.text)
    }
    function onFrameClose (event) {
      if (event?.frameId === frameId) onClose()
    }
    async function setup () {
      bridge = await api.load()
      if (!active) return
      bridgeRef.current = bridge
      setFrameApi(bridge)
      for (const [event, handler] of [['agent.session', onSessionUpdate], ['agent.sessionDeleted', onDeleted], ['agent.palette.send', onFrameSend], ['agent.palette.close', onFrameClose]]) {
        await bridge.events.on(event, handler)
        if (!active) {
          bridge.events.off(event, handler)
          return
        }
        subscriptions.push([event, handler])
      }
      if (sessionIdRef.current) {
        try {
          applySession(await execute(bridge, 'agent.getSession', sessionIdRef.current))
        } catch (err) {
          if (err.message === 'Session not found') {
            sessionIdRef.current = undefined
            onSession(undefined)
          }
          if (!initialMessage || err.message !== 'Session not found') throw err
        }
      }
      if (initialMessage && !startedRef.current) {
        startedRef.current = true
        await send(initialMessage)
      }
      inputRef.current?.focus()
    }
    setup().catch(err => active && setError(err.message))
    return () => {
      active = false
      if (bridge) subscriptions.forEach(([event, handler]) => bridge.events.off(event, handler))
    }
  }, [])

  React.useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const busy = sending || session?.busy

  React.useEffect(() => {
    onThinkingChange(!!busy)
  }, [busy, onThinkingChange])

  React.useEffect(() => {
    return () => onThinkingChange(false)
  }, [onThinkingChange])

  function newChat () {
    sessionIdRef.current = undefined
    onSession(undefined)
    setSession(undefined)
    setError('')
    setInput('')
    inputRef.current?.focus()
  }

  let frameSrc
  if (widgetUri && session?.id) {
    const url = new URL(widgetUri, window.location.href)
    url.searchParams.set('path', 'palette-chat')
    url.searchParams.set('sessionId', session.id)
    url.searchParams.set('frameId', frameId)
    frameSrc = url.href
  }

  return (
    <div className='Palette-agent'>
      <div className='Palette-agentHeader'>
        <button className='Palette-agentButton Button--utility' title='Back to search' aria-label='Back to search' onClick={onBack}><Icon name='arrowLeft' /></button>
        <span className='Palette-agentTitle'>{session?.title || 'Agent'}</span>
        <button className='Palette-agentButton Button--utility' title='New chat' aria-label='New chat' onClick={newChat}><Icon name='add' /></button>
      </div>
      {frameSrc && frameApi ? <Frame className='Palette-agentFrame' src={frameSrc} api={frameApi} title='Agent conversation' doUpdateTheme={local?.appliedTheme} autoresize={false} /> : <div className='Palette-agentMessages'>{session && !widgetUri ? 'Agent view is unavailable' : busy && 'Thinking...'}</div>}
      {error && <div className='Palette-agentError' role='alert'>{error}</div>}
      <form className='Palette-agentForm' onSubmit={event => { event.preventDefault(); send(input) }}>
        <input ref={inputRef} value={input} onChange={event => setInput(event.target.value)} placeholder='Message Agent' disabled={!!busy} />
        <button className='Palette-agentButton Button--utility' type='submit' disabled={!!busy || !input.trim()}>
          <Icon name='send' />
        </button>
      </form>
    </div>
  )
}