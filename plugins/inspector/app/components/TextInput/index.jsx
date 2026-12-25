/*
 * SPDX-FileCopyrightText: 2022 Sveriges Television AB
 *
 * SPDX-License-Identifier: MIT
 */

import React from 'react'
import './style.css'

import { useExpressionInput } from '../../hooks/useExpressionInput'

export function TextInput ({
  htmlFor,
  value = '',
  data = {},
  onChange = () => {},
  onBlur = () => {},
  invalid = false
}) {
  const {
    draft,
    error,
    commit,
    handleChange,
    handleKeyDown
  } = useExpressionInput({ value, data, onChange, multiline: true })

  function handleBlur (e) {
    commit()
    onBlur(e)
  }

  return (
    <textarea
      type='text'
      htmlFor={htmlFor}
      className='TextInput'
      value={draft}
      onChange={e => handleChange(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={handleBlur}
      aria-invalid={invalid || !!error}
      aria-description={error || undefined}
      title={error || undefined}
    />
  )
}
