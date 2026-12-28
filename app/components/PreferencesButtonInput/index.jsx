import React from 'react'
import './style.css'

import { Icon } from '../Icon'
import { PopupConfirm } from '../Popup/confirm'

import * as api from '../../api'

export function PreferencesButtonInput ({ label, buttonText, buttonIsLoading, command, confirmTitle, confirmMessage, confirmText, abortText }) {
  const [showConfirm, setShowConfirm] = React.useState(false)

  async function executeCommand () {
    if (!command || typeof command !== 'string') {
      return
    }

    const bridge = await api.load()
    bridge.commands.executeCommand(command)
  }

  function handleButtonClick () {
    if (confirmMessage) {
      setShowConfirm(true)
      return
    }
    
    executeCommand()
  }

  function handleConfirm (confirmed) {
    setShowConfirm(false)

    if (confirmed) {
      executeCommand()
    }
  }

  return (
    <>
      {
        confirmMessage &&
        <PopupConfirm
          open={showConfirm}
          confirmText={confirmText}
          abortText={abortText}
          onChange={confirmed => handleConfirm(confirmed)}
        >
          {
            confirmTitle &&
            <div className='u-heading--2'>{confirmTitle}</div>
          }
          {confirmMessage}
        </PopupConfirm>
      }
      <div className='PreferencesButtonInput'>
        {
          label &&
          (
            <>
              <label>{label}</label><br />
            </>
          )
        }
        <div className='PreferencesButtonInput-wrapper'>
          <button className='Button' onClick={() => handleButtonClick()}>{buttonText}</button>
          {
            buttonIsLoading &&
            (
              <div className='PreferencesButtonInput-loader'>
                <Icon name='spinner' />
              </div>
            )
          }
        </div>
      </div> 
    </>
  )
}
