import React from 'react'
import bridge from 'bridge'

import './style.css'
import { Icon } from '../Icon'

export function ChatInteractionConfirm ({ id, sessionId, text, approved }) {
  const [error, setError] = React.useState('')

  async function handleConfirm (confirmed) {
    try {
      await bridge.commands.executeCommand('agent.respond', sessionId, id, confirmed)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className={`ChatInteractionConfirm ${approved !== undefined && 'ChatInteractionConfirm--done'}`}>
      <div className='ChatInteractionConfirm-content'>
        {
          approved === true &&
          (
            <div className='ChatInteractionConfirm-icon'>
              <Icon name='success' preserveColors />
            </div>
          )
        }
        {
          approved === false &&
          (
            <div className='ChatInteractionConfirm-icon'>
              <Icon name='error' preserveColors />
            </div>
          )
        }
        {text}
      </div>
      {
          approved === undefined &&
        (
        <div className='ChatInteractionConfirm-actions'>
          <button className='Button Button--accent ChatInteractionConfirm-button' onClick={() => handleConfirm(true)}>
            Allow
          </button>
          <button className='Button ChatInteractionConfirm-button' onClick={() => handleConfirm(false)}>
            Deny
          </button>
        </div>
        )
      }
      {error && <div role='alert'>{error}</div>}
    </div>
  )
}