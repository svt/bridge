import React from 'react'

import { useExpressionInput } from './useExpressionInput'

describe('useExpressionInput', () => {
  let stateSetters

  beforeEach(() => {
    stateSetters = []
    jest.spyOn(React, 'useState').mockImplementation(initial => {
      const setState = jest.fn()
      stateSetters.push(setState)
      return [initial, setState]
    })
    jest.spyOn(React, 'useRef').mockImplementation(initial => ({ current: initial }))
    jest.spyOn(React, 'useEffect').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('applies ordinary text immediately', () => {
    const onChange = jest.fn()
    const input = useExpressionInput({ value: '', onChange })

    input.handleChange('hello')
    input.commit()

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('hello')
  })

  test.each(['=2 * 3', '==2 * 3'])('applies %s as ordinary text', value => {
    const onChange = jest.fn()
    const input = useExpressionInput({ value: '', onChange })

    input.handleChange(value)
    input.commit()

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(value)
  })

  test('commits embedded arithmetic without delaying named variables', () => {
    const onChange = jest.fn()
    const input = useExpressionInput({ value: '', onChange })

    input.handleChange('$(name)')
    expect(onChange).toHaveBeenCalledWith('$(name)')
    onChange.mockClear()

    input.handleChange('Total: $(2+5)')
    expect(onChange).not.toHaveBeenCalled()
    input.commit()

    expect(onChange).toHaveBeenCalledWith('Total: 7')
  })

  test('retains invalid embedded arithmetic for correction', () => {
    const onChange = jest.fn()
    const input = useExpressionInput({ value: 'original', onChange })

    input.handleChange('Total: $(1 +)')
    input.commit()

    expect(onChange).not.toHaveBeenCalled()
    expect(stateSetters[1]).toHaveBeenLastCalledWith('Invalid expression')
  })

  test('commits duration expressions as milliseconds', () => {
    const onChange = jest.fn()
    const data = { 'ui.expressionByDefault': true, 'ui.unit': 'ms' }
    const input = useExpressionInput({ value: '1000', data, onChange })

    input.handleChange('1m 30s')
    expect(onChange).not.toHaveBeenCalled()
    input.commit()

    expect(onChange).toHaveBeenCalledWith('90000')
    expect(stateSetters[0]).toHaveBeenLastCalledWith('90000')
  })

  test('retains invalid drafts without applying them', () => {
    const onChange = jest.fn()
    const input = useExpressionInput({ value: 'original', data: { 'ui.expressionByDefault': true }, onChange })

    input.handleChange('1 +')
    input.commit()

    expect(onChange).not.toHaveBeenCalled()
    expect(stateSetters[1]).toHaveBeenLastCalledWith('Invalid expression')
  })

  test('preserves variable references in opted-in fields', () => {
    const onChange = jest.fn()
    const data = { 'ui.expressionByDefault': true, 'ui.unit': 'ms' }
    const input = useExpressionInput({ value: '1000', data, onChange })

    input.handleChange('$(timer)')
    input.commit()

    expect(onChange).toHaveBeenCalledWith('$(timer)')
  })

  test('discards an uncommitted draft on Escape', () => {
    const onChange = jest.fn()
    const input = useExpressionInput({ value: 'original', onChange, multiline: true })
    const event = { key: 'Escape', preventDefault: jest.fn() }

    input.handleChange('$(2 * 3)')
    input.handleKeyDown(event)
    input.commit()

    expect(event.preventDefault).toHaveBeenCalled()
    expect(stateSetters[0]).toHaveBeenLastCalledWith('original')
    expect(onChange).not.toHaveBeenCalled()
  })

  test('commits multiline expressions with Control+Enter', () => {
    const onChange = jest.fn()
    const input = useExpressionInput({ value: '', onChange, multiline: true })
    const plainEnter = { key: 'Enter', preventDefault: jest.fn() }
    const shortcut = { key: 'Enter', ctrlKey: true, preventDefault: jest.fn() }

    input.handleChange('$(2 * 3)')
    input.handleKeyDown(plainEnter)
    expect(plainEnter.preventDefault).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()

    input.handleKeyDown(shortcut)
    expect(shortcut.preventDefault).toHaveBeenCalled()
    expect(onChange).toHaveBeenCalledWith('6')
  })
})