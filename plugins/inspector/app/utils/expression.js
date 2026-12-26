import jsep from 'jsep'

const TIME_UNITS_MS = {
  ms: 1,
  s: 1000,
  m: 60000,
  h: 3600000
}

const NUMBER_PATTERN = '(?:\\d+(?:\\.\\d+)?|\\.\\d+)'
const TIME_VALUE_REX = new RegExp(`(${NUMBER_PATTERN})\\s*(ms|s|m|h)\\b`, 'gi')
const TIME_PART_PATTERN = `${NUMBER_PATTERN}\\s*(?:ms|s|m|h)`
const TIME_SEQUENCE_REX = new RegExp(`^${TIME_PART_PATTERN}(?:\\s+${TIME_PART_PATTERN})+$`, 'i')

/**
 * @typedef {{
 *  type: string,
 *  value?: any,
 *  operator?: string,
 *  argument?: ExpressionNode,
 *  left?: ExpressionNode,
 *  right?: ExpressionNode
 * }} ExpressionNode
 */

/**
 * Evaluate a parsed expression using only
 * numeric literals and arithmetic operators
 * @param { ExpressionNode } node A jsep expression node
 * @param { number } depth Current nesting depth
 * @returns { number }
 */
function evaluateNode (node, depth = 0) {
  if (depth > 64) {
    throw new Error('Expression is too complex')
  }

  if (node.type === 'Literal' && typeof node.value === 'number') {
    return node.value
  }

  if (
    node.type === 'UnaryExpression' &&
    ['+', '-'].includes(node.operator)
  ) {
    const value = evaluateNode(node.argument, depth + 1)
    return node.operator === '-' ? -value : value
  }

  if (
    node.type === 'BinaryExpression' &&
    ['+', '-', '*', '/'].includes(node.operator)
  ) {
    const left = evaluateNode(node.left, depth + 1)
    const right = evaluateNode(node.right, depth + 1)

    switch (node.operator) {
      case '+':
        return left + right
      case '-':
        return left - right
      case '*':
        return left * right
      case '/':
        return left / right
      default:
        break
    }
  }

  throw new Error('Only arithmetic expressions are supported')
}

/**
 * Convert a minutes:seconds or hours:minutes:seconds
 * duration into milliseconds
 * @param { string } input A clock-formatted duration
 * @returns { number }
 */
function parseClock (input) {
  const negative = input.startsWith('-')
  const parts = (negative ? input.slice(1) : input).split(':')

  if (
    parts.length < 2 ||
    parts.length > 3 ||
    !parts.every(part => /^\d+(?:\.\d+)?$/.test(part))
  ) {
    throw new Error('Invalid duration')
  }

  if (
    parts.slice(0, -1).some(part => part.includes('.')) ||
    parts.slice(1).some(part => Number(part) >= 60)
  ) {
    throw new Error('Invalid duration')
  }

  const milliseconds = parts.reduce((total, part) => total * 60 + Number(part), 0) * 1000
  return negative ? -milliseconds : milliseconds
}

/**
 * Evaluate an inspector input when it is an expression,
 * preserving ordinary text and variable references
 *
 * @param { any } value The input value
 * @param {{
 *  expressionByDefault?: boolean,
 *  unit?: string
 * }} [options] Expression and unit settings
 * @returns { string }
 */
export function evaluateInput (value, { expressionByDefault = false, unit } = {}) {
  let input = String(value ?? '')
  let evaluatedEmbedded = false
  let position = 0

  while (position < input.length) {
    const start = input.indexOf('$(', position)
    if (start === -1) break

    let depth = 1
    let end = start + 2
    while (end < input.length && depth > 0) {
      if (input[end] === '(') depth++
      if (input[end] === ')') depth--
      end++
    }
    if (depth !== 0) break

    const expression = input.slice(start + 2, end - 1).trim()
    const arithmetic = unit === 'ms' ? expression.replace(/ms|s|m|h/gi, '') : expression
    if (arithmetic && /^[\d\s.+*/():-]+$/.test(arithmetic)) {
      const result = evaluateInput(expression, { expressionByDefault: true, unit })
      input = input.slice(0, start) + result + input.slice(end)
      position = start + result.length
      evaluatedEmbedded = true
    } else {
      position = end
    }
  }

  const trimmed = input.trim()

  if (!trimmed) {
    return input
  }

  if (evaluatedEmbedded || !expressionByDefault || trimmed.startsWith('=') || trimmed.includes('$(')) {
    return input
  }

  let expression = trimmed

  if (!expression || expression.length > 512) {
    throw new Error('Invalid expression')
  }

  let result

  if (unit === 'ms' && expression.includes(':')) {
    result = parseClock(expression)
  } else {
    if (unit === 'ms') {
      /* Convert time units to arithmetic in milliseconds before parsing */
      if (TIME_SEQUENCE_REX.test(expression)) {
        expression = expression.trim().replace(/\s+(?=\d|\.)/g, ' + ')
      }

      expression = expression.replace(TIME_VALUE_REX, (_, number, suffix) => {
        return `(${number} * ${TIME_UNITS_MS[suffix.toLowerCase()]})`
      })
    }

    result = evaluateNode(jsep(expression))
  }

  if (!Number.isFinite(result)) {
    throw new Error('Result must be finite')
  }

  /* Remove floating-point noise around nonzero integer results */
  const nearestInteger = Math.round(result)

  if (
    nearestInteger !== 0 &&
    Number.isSafeInteger(nearestInteger) &&
    Math.abs(result - nearestInteger) <= Number.EPSILON * Math.max(1, Math.abs(result)) * 4
  ) {
    result = nearestInteger
  }

  return String(result)
}
