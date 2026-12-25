import { evaluateInput } from './expression'

describe('evaluateInput', () => {
  test.each([
    ['1500', '1500'],
    ['1.5s', '1500'],
    ['1m 30s', '90000'],
    ['1:30.500', '90500'],
    ['-1:30.500', '-90500'],
    ['1:02:03.250', '3723250'],
    ['90:00', '5400000'],
    ['0.00029s', '0.29'],
    ['2 * 45000', '90000'],
    ['1h + 30m', '5400000']
  ])('converts %s to milliseconds', (input, expected) => {
    expect(evaluateInput(input, { expressionByDefault: true, unit: 'ms' })).toBe(expected)
  })

  test('requires a prefix outside opted-in fields', () => {
    expect(evaluateInput('2 * 3')).toBe('2 * 3')
    expect(evaluateInput('=2 * 3')).toBe('6')
    expect(evaluateInput('==2 * 3')).toBe('=2 * 3')
    expect(evaluateInput('=0.00000000000000001')).toBe('1e-17')
  })

  test('preserves empty values and variable references', () => {
    expect(evaluateInput('', { expressionByDefault: true, unit: 'ms' })).toBe('')
    expect(evaluateInput('$(my variable)', { expressionByDefault: true, unit: 'ms' })).toBe('$(my variable)')
    expect(evaluateInput('$(incomplete', { expressionByDefault: true, unit: 'ms' })).toBe('$(incomplete')
    expect(evaluateInput('value $(my variable)', { expressionByDefault: true, unit: 'ms' })).toBe('value $(my variable)')
    expect(evaluateInput('prefix $(my variable)')).toBe('prefix $(my variable)')
  })

  test.each(['1 +', '1 / 0', '1:60', '1:60:00', '=2 * $(duration)', 'process.exit()', 'x.y', '1 ** 2', '1s + 1kg'])('rejects invalid expressions: %s', input => {
    expect(() => evaluateInput(input, { expressionByDefault: true, unit: 'ms' })).toThrow()
  })
})