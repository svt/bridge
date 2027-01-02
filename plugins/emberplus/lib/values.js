// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

/**
 * @typedef {{
 *  label: String,
 *  value: Number
 * }} EnumOption
 */

const BOOLEANS = {
  true: true,
  on: true,
  1: true,
  false: false,
  off: false,
  0: false
}

/**
 * Get the type of a parameter, as
 * providers aren't required to specify it
 * @param { any } contents The contents of a parameter
 * @returns { String }
 */
function getType (contents) {
  if (contents.parameterType) {
    return contents.parameterType
  }
  if (contents.enumMap || contents.enumeration) {
    return 'ENUM'
  }

  switch (typeof contents.value) {
    case 'boolean':
      return 'BOOLEAN'
    case 'number':
      return 'REAL'
    default:
      return 'STRING'
  }
}

/**
 * @param { any } contents
 * @returns { EnumOption[] | undefined }
 */
function getOptions (contents) {
  if (contents.enumMap) {
    return Array.from(contents.enumMap, ([label, value]) => ({ label, value }))
  }
  return contents.enumeration?.split('\n').map((label, value) => ({ label, value }))
}

/**
 * Convert a parameter's value
 * to the form shown to users
 * @param { any } contents
 * @returns { any }
 */
function toDisplayValue (contents) {
  const { value, factor } = contents

  if (getType(contents) === 'ENUM') {
    return getOptions(contents)?.find(option => option.value === value)?.label ?? value
  }
  if (typeof value === 'number' && factor) {
    return value / factor
  }
  return value
}

/**
 * Convert user input to a value
 * that can be sent to the provider
 * @param { any } contents
 * @param { any } input
 * @returns { any }
 * @throws { Error } If the input isn't valid for the parameter
 */
function parseValue (contents, input) {
  const type = getType(contents)
  const text = String(input ?? '').trim()

  switch (type) {
    case 'TRIGGER':
      return 0
    case 'BOOLEAN': {
      const value = BOOLEANS[text.toLowerCase()]
      if (value === undefined) {
        throw new Error(`'${text}' is not a boolean`)
      }
      return value
    }
    case 'ENUM': {
      const option = getOptions(contents)?.find(option => option.label === text || String(option.value) === text)
      if (!option) {
        throw new Error(`'${text}' is not one of the parameter's options`)
      }
      return option.value
    }
    case 'INTEGER':
    case 'REAL': {
      let value = Number(text)
      if (text === '' || !Number.isFinite(value)) {
        throw new Error(`'${text}' is not a number`)
      }

      value *= contents.factor || 1
      if (type === 'INTEGER') {
        value = Math.round(value)
      }

      if (value < (contents.minimum ?? -Infinity) || value > (contents.maximum ?? Infinity)) {
        throw new Error(`'${text}' is out of range`)
      }
      return value
    }
    default:
      return String(input ?? '')
  }
}

exports.BOOLEANS = BOOLEANS
exports.getType = getType
exports.getOptions = getOptions
exports.toDisplayValue = toDisplayValue
exports.parseValue = parseValue
