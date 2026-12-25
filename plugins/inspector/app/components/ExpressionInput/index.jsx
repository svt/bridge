import React from 'react'

import { evaluateInput } from './expression'
import './style.css'

/**
 * Wrap a text input with expression editing
 * and commit handling
 * 
 * @param {{
 *  component: React.ElementType,
 *  value?: any,
 *  data?: {
 *    'ui.expressionByDefault'?: boolean,
 *    'ui.unit'?: string
 *  },
 *  onChange: (value: string) => void,
 *  multiline?: boolean,
 *  [key: string]: any
 * }} props
 * @returns { React.ReactElement }
 */
export function ExpressionInput ({
  component: Component,
  value,
  data = {},
  onChange,
  multiline = false,
  ...props
}) {
  const [draft, setDraft] = React.useState(value ?? '')
  const [error, setError] = React.useState('')

  const draftRef = React.useRef(draft)
  const dirtyRef = React.useRef(false)
  const lastEmittedRef = React.useRef(value)

  /* Keep external changes in sync without overwriting an uncommitted draft */
  React.useEffect(() => {
    if (value === lastEmittedRef.current || dirtyRef.current) {
      return
    }

    lastEmittedRef.current = value
    const next = value ?? ''

    draftRef.current = next
    setDraft(next)
    setError('')
  }, [value])

  /**
   * Update the draft and immediately apply ordinary text
   * @param { string } next The edited input value
   */
  function handleChange (next) {
    draftRef.current = next
    setDraft(next)
    setError('')
    dirtyRef.current = true

    if (!data['ui.expressionByDefault'] && !next.trimStart().startsWith('=')) {
      lastEmittedRef.current = next
      dirtyRef.current = false
      onChange(next)
    }
  }

  /**
   * Evaluate and apply the draft, or keep it
   * available for correction if it is invalid
   */
  function commit () {
    if (!dirtyRef.current) {
      return
    }

    try {
      const result = evaluateInput(draftRef.current, {
        expressionByDefault: data['ui.expressionByDefault'],
        unit: data['ui.unit']
      })

      draftRef.current = result
      setDraft(result)
      setError('')
      dirtyRef.current = false
      lastEmittedRef.current = result
      onChange(result)
    } catch (err) {
      setError('Invalid expression')
    }
  }

  /**
   * Commit on Enter or discard the draft on Escape
   * @param { React.KeyboardEvent } event
   */
  function handleKeyDown (event) {
    if (
      event.key === 'Enter' &&
      (!multiline || event.ctrlKey || event.metaKey)
    ) {
      event.preventDefault()
      commit()
    }

    if (event.key === 'Escape' && dirtyRef.current) {
      event.preventDefault()
      const next = value ?? ''

      draftRef.current = next
      setDraft(next)
      setError('')
      dirtyRef.current = false
    }
  }

  return (
    <div className='ExpressionInput'>
      <Component
        {...props}
        data={data}
        value={draft}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={commit}
        invalid={!!error}
      />
      {
        error && <div className='ExpressionInput-error' role='alert'>{error}</div>
      }
    </div>
  )
}