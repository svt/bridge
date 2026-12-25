/*
 * SPDX-FileCopyrightText: 2022 Sveriges Television AB
 *
 * SPDX-License-Identifier: MIT
 */

import React from 'react'
import './style.css'

export function TextInput ({
  htmlFor,
  value = '',
  onChange = () => {},
  onKeyDown = () => {},
  onBlur = () => {},
  invalid = false
}) {
  return (
    <textarea
      type='text'
      htmlFor={htmlFor}
      className='TextInput'
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      aria-invalid={invalid}
    />
  )
}
