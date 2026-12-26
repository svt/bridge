/*
 * SPDX-FileCopyrightText: 2024 Sveriges Television AB
 *
 * SPDX-License-Identifier: MIT
 */

import React from 'react'
import './style.css'

import { StringInput } from '../StringInput'
import { useExpressionInput } from '../../hooks/useExpressionInput'

const VARIABLE_REGEX = /\$\(/g

function stringEndsWithUnclosedVariable (str) {
  if (!str) {
    return false
  }
  const parts = `${str}`.split(VARIABLE_REGEX)
  const lastPart = parts[parts.length - 1]
  return lastPart.indexOf(')') === -1 && parts.length > 1
}

function getLastUnfinishedVariable (str) {
  const parts = str.split(VARIABLE_REGEX)
  return parts[parts.length - 1]
}

function getCompletion (str, completions) {
  const matches = completions
    .filter(completion => completion.indexOf(str) === 0)
    .sort((a, b) => a.length - b.length)

  return matches[0]
}

/**
 * Get all possible paths to
 * leaves from an object in
 * dot-notation
 * 
 * @param { Object } obj 
 * @returns { String[] }
 */
function getPathsFromObject (obj) {
  if (!obj || typeof obj !== 'object') {
    return []
  }

  const out = []
  for (const key of Object.keys(obj)) {
    out.push(key)

    if (typeof obj[key] === 'object') {
      const subpaths = getPathsFromObject(obj[key])
        .map(subpath => `${key}.${subpath}`)
      out.push(...subpaths)
    }
  }
  return out
}

export function VariableStringInput ({
  htmlFor,
  value = '',
  data = {},
  onChange = () => {},
  onBlur = () => {},
  invalid = false,
  variableContext = {},
  large
}) {
  const {
    draft,
    error,
    commit,
    handleChange,
    handleKeyDown: handleExpressionKeyDown
  } = useExpressionInput({ value, data, onChange })
  
  const [suggestion, setSuggestion] = React.useState()
  const suggestionRef = React.useRef(null)

  const paths = React.useMemo(() => {
    return getPathsFromObject(variableContext)
  }, [variableContext])

  React.useEffect(() => {
    if (!stringEndsWithUnclosedVariable(draft)) {
      setSuggestion('')
      return
    }

    const lastUnfinishedVariable = getLastUnfinishedVariable(draft)
    const suggestion = getCompletion(lastUnfinishedVariable, paths)

    if (!suggestion) {
      setSuggestion('')
      return
    }

    setSuggestion(suggestion.substring(lastUnfinishedVariable.length))
  }, [draft, paths])

  function handleScroll (e) {
    if (suggestionRef.current) {
      suggestionRef.current.scrollLeft = e.target.scrollLeft
    }
  }

  function handleKeyDown (e) {
    handleExpressionKeyDown(e)

    if (e.defaultPrevented) {
      return
    }

    if (!suggestion) {
      return
    }

    if (e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault()
      handleChange(draft + suggestion)
    }
  }

  function handleBlur (e) {
    commit()
    onBlur(e)
  }

  return (
    <div className={`VariableStringInput ${data['ui.glyph'] && 'VariableStringInput--glyph'}`}>
      <div ref={suggestionRef} className='VariableStringInput-suggestion'>{draft}{suggestion}</div>
      <StringInput
        htmlFor={htmlFor}
        value={draft}
        data={data}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        invalid={invalid || !!error}
        validationMessage={error}
        onScroll={handleScroll}
        large={large}
      />
    </div>
  )
}
