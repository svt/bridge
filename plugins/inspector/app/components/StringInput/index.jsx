/*
 * SPDX-FileCopyrightText: 2022 Sveriges Television AB
 *
 * SPDX-License-Identifier: MIT
 */

import React from 'react'
import './style.css'

export function StringInput ({
  htmlFor,
  value = '',
  data = {},
  onChange = () => {},
  onKeyDown = () => {},
  onBlur = () => {},
  onScroll = () => {},
  invalid = false,
  validationMessage = '',
  large
}) {
  return (
    <input
      type='text'
      htmlFor={htmlFor}
      className={`StringInput ${data['ui.glyph'] && 'StringInput--glyph'} ${large ? 'StringInput--large' : ''}`}
      value={value || ''}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => onKeyDown(e)}
      onBlur={onBlur}
      onScroll={e => onScroll(e)}
      aria-invalid={invalid}
      aria-description={validationMessage || undefined}
      title={validationMessage || undefined}
    />
  )
}
