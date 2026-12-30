import React from 'react'
import { createPortal } from 'react-dom'

import './style.css'

import integrations from './integrations'

import { Icon } from '../Icon'
import { AgentChat } from './AgentChat'
import { CommandModal } from '../CommandModal'
import { ThinkingOutline } from './ThinkingOutline'
import { SharedContext } from '../../sharedContext'

import { useShortcutTrigger } from '../../hooks/useShortcutTrigger'

import * as windowUtils from '../../utils/window'
import * as api from '../../api'

const paletteSessions = new Map()

export const Palette = ({ title, open, onOpen = () => {}, onClose = () => {} }) => {
  const [shared] = React.useContext(SharedContext)
  const elRef = React.useRef()
  const outlineTargetRef = React.useRef()
  const inputRef = React.useRef()
  const inputVersionRef = React.useRef(0)
  const agentChatKeyRef = React.useRef(0)

  const [result, setResult] = React.useState([])
  const [query, setQuery] = React.useState('')
  const [agentMode, setAgentMode] = React.useState(false)
  const [agentChatMounted, setAgentChatMounted] = React.useState(false)
  const [agentChatKey, setAgentChatKey] = React.useState(0)
  const [agentThinking, setAgentThinking] = React.useState(false)
  const [activeSessionId, setActiveSessionId] = React.useState()
  const [initialMessage, setInitialMessage] = React.useState('')
  const [agentRegistered, setAgentRegistered] = React.useState(false)
  const paletteShortcut = useShortcutTrigger('openPalette', api.load)
  const workspaceId = shared?._id
  const agentRunning = !!shared?._agent?.available
  const sessionsAvailable = agentRunning && agentRegistered
  const agentAvailable = sessionsAvailable && !!shared?._agent?.configured

  React.useEffect(() => {
    let active = true
    setAgentRegistered(false)
    if (open && agentRunning) {
      api.load().then(bridge => bridge.commands.executeCommand('commands.hasCommand', 'agent.query'))
        .then(registered => {
          if (!active) return
          setAgentRegistered(!!registered)
        })
        .catch(() => { if (active) setAgentRegistered(false) })
    }
    return () => { active = false }
  }, [open, agentRunning, workspaceId])

  /**
   * Collect results from
   * all integrations
   * on input
   * 
   * This function will update
   * the state 'result'
   * 
   * @param { String } input 
   * @returns 
   */
  async function updateResults (input, available) {
    const version = ++inputVersionRef.current
    const newResult = []
    for (const integration of integrations) {
      if (input === '' && !integration.showWhenEmpty) continue
      const hasPrefix = input.startsWith(integration.prefix || '\0')

      /*
      Prefixed integrations are exclusive, they replace
      all others when the input starts with their prefix
      */
      const prefixed = integrations.some(({ prefix }) => prefix && input.startsWith(prefix))
      if (prefixed !== hasPrefix) {
        continue
      }

      newResult.push({
        label: integration.label,
        rows: await integration.get({
          query: hasPrefix ? input.slice(integration.prefix.length) : input,
          agentAvailable: available,
          onSelectSession: selectAgentSession
        })
      })
    }
  
    if (version === inputVersionRef.current) {
      setResult(newResult)
    }
  }

  function handleInput (input) {
    setQuery(input)
    updateResults(input, sessionsAvailable)
  }

  /*
  Reset and focus the input
  whenever the palette is
  opened or closed
  */
  React.useEffect(() => {
    inputVersionRef.current++
    setQuery('')
    setResult([])
    setInitialMessage('')
    setAgentMode(false)
    if (open) {
      inputRef.current?.focus()
    }
  }, [open])

  React.useEffect(() => {
    setAgentMode(false)
    setAgentChatMounted(false)
    agentChatKeyRef.current++
    setAgentChatKey(agentChatKeyRef.current)
    setActiveSessionId(paletteSessions.get(workspaceId))
    setInitialMessage('')
  }, [workspaceId])

  React.useEffect(() => {
    if (open && !agentMode) updateResults(query, sessionsAvailable)
  }, [open, agentMode, sessionsAvailable, workspaceId])

  React.useEffect(() => {
    if (!open || agentMode || !sessionsAvailable) return
    let active = true
    let bridge
    const subscriptions = []

    function refreshSessions () {
      if (active) updateResults(query, sessionsAvailable)
    }

    async function setup () {
      bridge = await api.load()
      if (!active) return
      for (const event of ['agent.session', 'agent.sessionDeleted']) {
        await bridge.events.on(event, refreshSessions)
        if (!active) {
          bridge.events.off(event, refreshSessions)
          return
        }
        subscriptions.push(event)
      }
    }

    setup()
    return () => {
      active = false
      if (bridge) subscriptions.forEach(event => bridge.events.off(event, refreshSessions))
    }
  }, [open, agentMode, sessionsAvailable, query, workspaceId])

  function selectAgentSession (id) {
    if (!agentChatMounted || id !== activeSessionId) {
      agentChatKeyRef.current++
      setAgentChatKey(agentChatKeyRef.current)
    }
    paletteSessions.set(workspaceId, id)
    setActiveSessionId(id)
    setInitialMessage('')
    setAgentChatMounted(true)
    setAgentMode(true)
  }

  function askAgent () {
    if (!agentAvailable || !query.trim()) {
      return
    }
    agentChatKeyRef.current++
    setAgentChatKey(agentChatKeyRef.current)
    setAgentChatMounted(true)
    setInitialMessage(query.trim())
    setAgentMode(true)
  }

  /*
  Close the palette
  using the escape key
  */
  React.useEffect(() => {
    if (!open) {
      return
    }

    function onKeyDown (e) {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  function select (currentEl, direction) {
    let nextTarget
    const items = Array.from(elRef.current.querySelectorAll('.is-selectable'))

    /*
    Select the first row if the
    current element is not in the set
    */
    if (currentEl.className.indexOf('is-selectable') === -1) {
      items[0].focus()
      return
    }

    const index = items.findIndex(el => el === currentEl)

    if (direction < 0) {
      const nextIndex = index - 1

      /*
      Select the last item if we're
      at the top of the list
      */
      if (nextIndex < 0) {
        nextTarget = items[items.length - 1]
      } else {
        nextTarget = items[nextIndex]
      }
    }

    if (direction > 0) {
      const nextIndex = index + 1

      /*
      Select the first item if we're
      at the end of the list
      */
      if (nextIndex > items.length - 1) {
        nextTarget = items[0]
      } else {
        nextTarget = items[nextIndex]
      }
    }

    if (!nextTarget) {
      return
    }

    nextTarget.focus()
  }

  function handleRowKeyDown (e) {
    switch (e.key) {
      /*
      Click all children
      when enter is pressed
      */
      case 'Enter':
        for (const child of e.target.children) {
          child.click()
        }
        break
      case 'ArrowDown':
        select(e.target, 1)
        break
      case 'ArrowUp':
        select(e.target, -1)
        break
    }
  }

  function handleInputKeyDown (e) {
    switch (e.key) {
      case 'Enter':
        if (agentAvailable) {
          e.preventDefault()
          askAgent()
        }
        break
      /*
      Override arrow up and arrow down
      for the input element to
      select rows rather than
      its text content,

      and override escape
      to close the palette
      */
      case 'ArrowDown':
        e.preventDefault()
        select(e.target, 1)
        break
      case 'ArrowUp':
        e.preventDefault()
        select(e.target, -1)
        break
      case 'Escape':
        e.preventDefault()
        inputRef.current?.blur()
        onClose()
        break
    }
  }

  return (
    <div ref={elRef} className='Palette'>
      <CommandModal />
      {
        open &&
        createPortal(
          <div className='Palette-backdrop' onClick={() => onClose()} onContextMenu={() => onClose()} />,
          document.body
        )
      }
      <ThinkingOutline targetRef={outlineTargetRef} active={agentThinking} />
      <div ref={outlineTargetRef} className={`Palette-input ${open ? 'is-open' : ''} ${(result.some(({ rows }) => rows.length) || (agentAvailable && query) || (open && agentMode)) ? 'has-results' : ''} ${(windowUtils.isWindows() && windowUtils.isElectron()) ? 'is-windows' : ''}`}>
        {agentChatMounted && (
          <div style={{ display: open && agentMode ? '' : 'none' }}>
          <AgentChat
            key={agentChatKey}
            initialSessionId={activeSessionId}
            initialMessage={initialMessage}
            widgetUri={shared?._widgets?.['bridge.plugins.agent']?.uri}
            open={open && agentMode}
            onThinkingChange={setAgentThinking}
            onSession={id => {
              if (agentChatKey !== agentChatKeyRef.current) return
              if (id) paletteSessions.set(workspaceId, id)
              else paletteSessions.delete(workspaceId)
              setActiveSessionId(id)
            }}
            onBack={() => { setAgentMode(false); setInitialMessage(''); setTimeout(() => inputRef.current?.focus(), 0) }}
            onClose={onClose}
          />
          </div>
        )}
        {(!agentMode || !open) && <>
        <div className={`Palette-search ${paletteShortcut && !query ? 'has-shortcut' : ''}`}>
          <div className='Palette-icon'>
            <Icon name='search' />
          </div>
          <input
            ref={inputRef}
            type='text'
            value={query}
            className='is-selectable'
            onKeyDown={e => handleInputKeyDown(e)}
            onChange={e => handleInput(e.target.value)}
            onFocus={() => onOpen()}
            placeholder={title || ''}
          />
          {
            paletteShortcut && !query &&
            (
              <span className='Palette-shortcut' aria-hidden='true'>
                {paletteShortcut}
              </span>
            )
          }
        </div>
        {
          /*
          Render all integrations one by one
          if there are results to render
          */
          (open && (result.some(({ rows }) => rows.length) || (agentAvailable && query.trim())))
          ? (
              <div className='Palette-result'>
                {agentAvailable && !!query.trim() && (
                  <div
                    className='Palette-askAgent Palette-row is-selectable'
                    role='button'
                    onClick={askAgent}
                    onKeyDown={e => handleInputKeyDown(e)}
                    tabIndex={0}
                  >
                    <Icon name='agent' /> Ask Agent
                  </div>
                )}
                {
                  /*
                  Filter out integrations that
                  didn't return any results
                  */
                  result
                    .filter(({ rows }) => rows.length)
                    .flatMap(({ label, rows }) => {
                      return ([
                          <label key={label} className='Palette-resultLabel u-text--label'>{label}</label>,
                          rows.flatMap((row, i) => {
                            return (
                              <div
                                key={`${label}:${i}`}
                                className='Palette-row is-selectable'
                                onClick={() => onClose()}
                                onKeyDown={e => handleRowKeyDown(e)}
                                tabIndex={0}
                              >
                                {row}
                              </div>
                            )
                          })
                        ]
                      )
                    })
                }
              </div>
            )
          : <></>
        }
        </>}
      </div>
    </div>
  )
}
