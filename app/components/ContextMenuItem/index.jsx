import React from 'react'
import './style.css'

import { ContextMenu } from '../ContextMenu'
import { Icon } from '../Icon'

import { useShortcutTrigger } from '../../hooks/useShortcutTrigger'

import * as api from '../../api'

/**
 * The x-axis offset used for
 * nested context menus
 * @type { Number }
 */
const CTX_MENU_OFFSET_X_PX = 140

/**
 * A delay applied to when the
 * mouse leaves the current item
 * @type { Number }
 */
const MOUSE_LEAVE_DELAY_MS = 150

export const ContextMenuItem = ({ text, shortcutId, children = [], onClick = () => {} }) => {
  const elRef = React.useRef()
  const shortcutTriggerString = useShortcutTrigger(shortcutId, api.load)

  /*
  Delayed hover is used for preventing unmounting of
  child menus when the cursor leaves the item,
  regular hover is used for tinting the item
  */
  const [delayedHover, setDelayedHover] = React.useState(false)
  const [hover, setHover] = React.useState(false)

  const childArr = Array.isArray(children) ? children : [children]

  const timeoutRef = React.useRef()

  function handleMouseEnter () {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
    }
    setDelayedHover(true)
    setHover(true)
  }

  function handleMouseLeave () {
    clearTimeout(timeoutRef.current)
    setHover(false)
    timeoutRef.current = setTimeout(() => {
      setDelayedHover(false)
    }, MOUSE_LEAVE_DELAY_MS)
  }

  function handleKeyDown (e) {
    if (e.key === 'Enter') {
      onClick()
    }
  }

  function handleFocus (e) {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
    }
    setDelayedHover(true)
    setHover(true)
  }

  function handleBlur () {
    clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      setDelayedHover(false)
      setHover(false)
    }, 0)
  }

  const bounds = elRef.current?.getBoundingClientRect()

  return (
    <div
      ref={elRef}
      className={`ContextMenuItem ${hover ? 'is-hovered' : ''}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={() => onClick()}
      onKeyDown={e => handleKeyDown(e)}
      onFocus={e => handleFocus(e)}
      onBlur={() => handleBlur()}
      tabIndex={0}
    >
      <div className='ContextMenuItem-text'>
        <span className='ContextMenuItem-label'>{text}</span>
        {
          shortcutTriggerString && !childArr?.length &&
          <span className='ContextMenuItem-shortcut'>{shortcutTriggerString}</span>
        }
      </div>
      {
        childArr.length > 0 &&
        <Icon name='arrowRight' />
      }
      {
        delayedHover && childArr.length > 0
          ? (
            <ContextMenu x={bounds?.x + CTX_MENU_OFFSET_X_PX} y={bounds?.y + bounds?.height / 2}>
              {children}
            </ContextMenu>
            )
          : <></>
      }
    </div>
  )
}
