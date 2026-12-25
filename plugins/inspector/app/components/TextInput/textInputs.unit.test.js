import React from 'react'
import ReactDOMServer from 'react-dom/server'

import { TextInput } from './index'
import { VariableStringInput } from '../VariableStringInput'
import { useExpressionInput } from '../../hooks/useExpressionInput'

jest.mock('./style.css', () => ({}))
jest.mock('../VariableStringInput/style.css', () => ({}))
jest.mock('../StringInput/style.css', () => ({}))
jest.mock('../../hooks/useExpressionInput', () => ({ useExpressionInput: jest.fn() }))

describe('expression-enabled text inputs', () => {
  beforeEach(() => {
    useExpressionInput.mockReturnValue({
      draft: 'invalid expression',
      error: 'Invalid expression',
      handleChange: jest.fn(),
      handleKeyDown: jest.fn(),
      commit: jest.fn()
    })
  })

  test.each([
    ['text input', TextInput, true],
    ['variable string input', VariableStringInput, undefined]
  ])('%s renders generic validation feedback', (name, Component, multiline) => {
    const data = { 'ui.expressionByDefault': true, 'ui.unit': 'ms' }
    const onChange = jest.fn()
    const html = ReactDOMServer.renderToStaticMarkup(React.createElement(Component, { value: '1000', data, onChange }))

    expect(useExpressionInput).toHaveBeenLastCalledWith(expect.objectContaining({ value: '1000', data, onChange, ...(multiline ? { multiline } : {}) }))
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('title="Invalid expression"')
    expect(html).not.toContain('ExpressionInput')
  })
})