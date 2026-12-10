import React from 'react'
import bridge from 'bridge'

import { ChatConversation } from '../components/ChatConversation'

export function PaletteChat ({ sessionId, frameId }) {
  const [session, setSession] = React.useState()
  const [error, setError] = React.useState('')
  const conversationRef = React.useRef()

  React.useEffect(() => {
    let active = true

    function updateSession (next) {
      if (!active || next.id !== sessionId) return
      setSession(current => current?.version > next.version ? current : next)
    }

    function onKeyDown (event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        bridge.events.emitLocally('agent.palette.close', { frameId })
      }
    }

    async function setup () {
      await bridge.events.on('agent.session', updateSession)
      if (!active) {
        bridge.events.off('agent.session', updateSession)
        return
      }
      const current = await bridge.commands.executeCommand('agent.getSession', sessionId)
      updateSession(current)
    }

    document.documentElement.classList.add('is-palette-chat')
    window.addEventListener('keydown', onKeyDown)
    setup().catch(err => active && setError(err.message))
    return () => {
      active = false
      window.removeEventListener('keydown', onKeyDown)
      bridge.events.off('agent.session', updateSession)
      document.documentElement.classList.remove('is-palette-chat')
    }
  }, [sessionId, frameId])

  React.useEffect(() => {
    conversationRef.current?.scrollTo(0, conversationRef.current.scrollHeight)
  }, [session?.version])

  function resend ({ text }) {
    bridge.events.emitLocally('agent.palette.send', { frameId, text })
  }

  return (
    <div className='PaletteChat' ref={conversationRef} aria-live='polite'>
      <ChatConversation
        messages={session?.messages || []}
        busy={session?.busy}
        onSend={resend}
        onRender={() => conversationRef.current?.scrollTo(0, conversationRef.current.scrollHeight)}
      />
      {error && <div className='PaletteChat-error' role='alert'>{error}</div>}
    </div>
  )
}