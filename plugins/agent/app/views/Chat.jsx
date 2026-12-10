import React from 'react'
import bridge from 'bridge'

import { ChatConversation } from '../components/ChatConversation'
import { ChatFooter } from '../components/ChatFooter'
import { ChatHero } from '../components/ChatHero'
import { NotConfigured } from '../components/NotConfigured'
import { Icon } from '../components/Icon'

export function Chat () {
  const [session, setSession] = React.useState()
  const [sessions, setSessions] = React.useState([])
  const [showSessions, setShowSessions] = React.useState(false)
  const [isConfigured, setIsConfigured] = React.useState(false)
  const [error, setError] = React.useState('')
  const selectedRef = React.useRef()
  const sendingRef = React.useRef(false)
  const conversationRef = React.useRef()

  React.useEffect(() => {
    let active = true
    const subscriptions = []

    function updateSession (next) {
      if (!active) return
      setSessions(current => {
        const previous = current.find(item => item.id === next.id)
        if (previous && previous.version > next.version) return current
        return [next, ...current.filter(item => item.id !== next.id)].sort((first, second) => second.updatedAt - first.updatedAt)
      })
      if (selectedRef.current === next.id) {
        setSession(current => current?.id === next.id && current.version > next.version ? current : next)
      }
    }

    function onDeleted ({ sessionId }) {
      setSessions(current => current.filter(item => item.id !== sessionId))
      if (selectedRef.current === sessionId) {
        selectedRef.current = undefined
        setSession(undefined)
      }
    }

    function onStateChange (state) {
      setIsConfigured(!!state?._agent?.configured)
    }

    async function setup () {
      for (const [event, handler] of [['agent.session', updateSession], ['agent.sessionDeleted', onDeleted], ['state.change', onStateChange]]) {
        await bridge.events.on(event, handler)
        if (!active) {
          bridge.events.off(event, handler)
          return
        }
        subscriptions.push([event, handler])
      }
      const [available, existing] = await Promise.all([
        bridge.state.get('_agent'),
        bridge.commands.executeCommand('agent.listSessions')
      ])
      if (!active) return
      setIsConfigured(!!available?.configured)
      existing.forEach(updateSession)
      if (existing.length && !selectedRef.current) {
        selectedRef.current = existing[0].id
        setSession(existing[0])
      }
    }

    setup().catch(err => active && setError(err.message))
    return () => {
      active = false
      subscriptions.forEach(([event, handler]) => bridge.events.off(event, handler))
    }
  }, [])

  function selectSession (next) {
    selectedRef.current = next?.id
    setSession(next)
    setShowSessions(false)
    setError('')
  }

  async function handleSendMessage ({ text }) {
    if (sendingRef.current || session?.busy || !text?.trim()) return
    sendingRef.current = true
    setError('')
    try {
      let current = session
      if (!current) {
        current = await bridge.commands.executeCommand('agent.createSession')
        selectSession(current)
      }
      await bridge.commands.executeCommand('agent.query', { sessionId: current.id, text })
      const updated = await bridge.commands.executeCommand('agent.getSession', current.id)
      if (selectedRef.current === updated.id) setSession(previous => previous?.id === updated.id && previous.version > updated.version ? previous : updated)
    } catch (err) {
      setError(err.message)
    } finally {
      sendingRef.current = false
    }
  }

  async function deleteSession (item) {
    if (!window.confirm(`Delete "${item.title}"?`)) return
    try {
      await bridge.commands.executeCommand('agent.deleteSession', item.id)
    } catch (err) {
      setError(err.message)
    }
  }

  const messages = session?.messages || []
  const lastModel = [...messages].reverse().find(item => item.model)
  const lastUsage = [...messages].reverse().find(item => item.contextUsage !== undefined)
  const canChat = isConfigured || !!session

  return (
    <div className='Chat'>
      <header className='Chat-header'>
        <button className='Chat-headerButton' title={showSessions ? 'Back to chat' : 'Sessions'} aria-label={showSessions ? 'Back to chat' : 'Sessions'} onClick={() => setShowSessions(!showSessions)}>
          <span className={showSessions ? 'Chat-backIcon' : ''}><Icon name={showSessions ? 'back' : 'list'} /></span>
        </button>
        <span className='Chat-title'>{showSessions ? 'Sessions' : session?.title || 'New chat'}</span>
        <button className='Chat-headerButton' title='New chat' aria-label='New chat' onClick={() => selectSession(undefined)}><Icon name='add' /></button>
      </header>
      {error && <div className='Chat-error' role='alert'>{error}</div>}
      {showSessions ? (
        <div className='Chat-sessions'>
          {sessions.length === 0 && <div className='Chat-empty'>No sessions yet</div>}
          {sessions.map(item => (
            <div className='Chat-session' key={item.id}>
              <button className='Chat-sessionName' onClick={() => selectSession(item)}>{item.title}</button>
              <button className='Chat-headerButton' title='Delete session' aria-label='Delete session' onClick={() => deleteSession(item)}><Icon name='close' /></button>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div ref={conversationRef} className='Chat-conversation'>
            {!canChat && <NotConfigured />}
            {messages.length === 0 && canChat && <ChatHero onSend={handleSendMessage} />}
            <ChatConversation messages={messages} busy={session?.busy} onSend={handleSendMessage} onRender={() => conversationRef.current?.scrollTo(0, conversationRef.current.scrollHeight)} />
          </div>
          {canChat && <div className='Chat-footer'><ChatFooter model={lastModel?.model} contextUsage={lastUsage?.contextUsage || 0} isThinking={!!session?.busy} onSend={handleSendMessage} /></div>}
        </>
      )}
    </div>
  )
}