import React from 'react'
import { createPortal } from 'react-dom'

import './style.css'

import integrations from './integrations'
import { CommandModal } from '../CommandModal'
import { Icon } from '../Icon'
import { AgentChat } from './AgentChat'
import { SharedContext } from '../../sharedContext'

import * as windowUtils from '../../utils/window'
import * as api from '../../api'

const paletteSessions = new Map()

export const Palette = ({ title, open, onOpen = () => {}, onClose = () => {} }) => {
  const [shared] = React.useContext(SharedContext)
  const elRef = React.useRef()
  const inputRef = React.useRef()
  const inputVersionRef = React.useRef(0)

  const [result, setResult] = React.useState([])
  const [query, setQuery] = React.useState('')
  const [agentMode, setAgentMode] = React.useState(false)
  const [initialMessage, setInitialMessage] = React.useState('')
  const [agentRegistered, setAgentRegistered] = React.useState(false)
  const workspaceId = shared?._id
  const agentConfigured = !!shared?._agent?.available && !!shared?._agent?.configured
  const agentAvailable = agentConfigured && agentRegistered

  React.useEffect(() => {
    let active = true
    setAgentRegistered(false)
    if (open && agentConfigured) {
      api.load().then(bridge => bridge.commands.executeCommand('commands.has', 'agent.query'))
        .then(registered => {
          if (!active) return
          setAgentRegistered(!!registered)
          if (registered && paletteSessions.has(workspaceId)) setAgentMode(true)
        })
        .catch(() => { if (active) setAgentRegistered(false) })
    }
    return () => { active = false }
  }, [open, agentConfigured, workspaceId])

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
  async function handleInput (input) {
    const version = ++inputVersionRef.current
    setQuery(input)
    if (input === '') {
      setResult([])
      return
    }

    const newResult = []
    for (const integration of integrations) {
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
        rows: await integration.get({ query: hasPrefix ? input.slice(integration.prefix.length) : input })
      })
    }
  
    if (version === inputVersionRef.current) {
      setResult(newResult)
    }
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
    if (open) {
      inputRef.current?.focus()
    }
  }, [open])

  React.useEffect(() => {
    setAgentMode(false)
    setInitialMessage('')
  }, [workspaceId])

  function askAgent () {
    if (!agentAvailable || !query.trim()) {
      return
    }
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

  function handleAskAgentKeyDown (event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      select(event.currentTarget, event.key === 'ArrowDown' ? 1 : -1)
    }
  }

  function handleInputKeyDown (e) {
    switch (e.key) {
      case 'Enter':
        if (agentAvailable && query.trim()) {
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
      <div className={`Palette-input ${open ? 'is-open' : ''} ${(result.length || (agentAvailable && query) || (open && agentMode)) ? 'has-results' : ''} ${(windowUtils.isWindows() && windowUtils.isElectron()) ? 'is-windows' : ''}`}>
        {agentMode && (
          <div style={{ display: open ? '' : 'none' }}>
          <AgentChat
            initialSessionId={paletteSessions.get(workspaceId)}
            initialMessage={initialMessage}
            widgetUri={shared?._widgets?.['bridge.plugins.agent']?.uri}
            onSession={id => { if (id) paletteSessions.set(workspaceId, id); else paletteSessions.delete(workspaceId) }}
            onBack={() => { setAgentMode(false); setInitialMessage(''); setTimeout(() => inputRef.current?.focus(), 0) }}
            onClose={onClose}
          />
          </div>
        )}
        {(!agentMode || !open) && <>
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
          /*
          Render all integrations one by one
          if there are results to render
          */
          (open && (result.length || (agentAvailable && query.trim())))
          ? (
              <div className='Palette-result'>
                {agentAvailable && !!query.trim() && (
                  <div
                    className='Palette-askAgent Palette-row is-selectable'
                    role='button'
                    onClick={askAgent}
                    onKeyDown={handleAskAgentKeyDown}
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
