// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

/**
 * @type { import('../../../api').Api }
 */
const bridge = require('bridge')

const devices = require('./devices')
const { BOOLEANS } = require('./values')

const Logger = require('../../../lib/Logger')
const logger = new Logger({ name: 'EmberplusPlugin' })

const TRIGGER_TYPE = 'bridge.emberplus.trigger'

/*
Limit how often a trigger can fire, as it
may write to the parameter it's listening to
*/
const MAX_FIRES_PER_SECOND = 10

/**
 * Timestamps of the latest
 * fires, indexed by item id
 * @type { Map.<String, Number[]> }
 */
const fires = new Map()

function isEqual (value, target) {
  switch (typeof value) {
    case 'boolean':
      return BOOLEANS[target.toLowerCase()] === value
    case 'number':
      return target !== '' && Number(target) === value
    default:
      return String(value) === target
  }
}

function matches (condition, value, target) {
  switch (condition) {
    case 'equals':
      return isEqual(value, target)
    case 'notEquals':
      return !isEqual(value, target)
    case 'above':
      return target !== '' && value > Number(target)
    case 'below':
      return target !== '' && value < Number(target)
    default:
      return true
  }
}

/**
 * Triggers fire when their condition goes from unmet
 * to met, except 'change' which fires on every change
 */
function shouldFire (condition = 'change', value, previous, target = '') {
  if (!matches(condition, value, String(target))) {
    return false
  }
  return condition === 'change' || !matches(condition, previous, String(target))
}

function isRateLimited (id) {
  const now = Date.now()
  const recent = (fires.get(id) || []).filter(time => now - time < 1000)
  if (recent.length >= MAX_FIRES_PER_SECOND) {
    return true
  }
  fires.set(id, [...recent, now])
  return false
}

async function findTriggers () {
  const items = await bridge.state.get('items')
  const types = await bridge.state.get('_types')
  if (!items || !types) {
    return []
  }

  const isTriggerType = {}
  return Object.values(items).filter(item => {
    isTriggerType[item.type] ??= item.type === TRIGGER_TYPE ||
      !!bridge.types.renderType(item.type, types)?.ancestors?.includes(TRIGGER_TYPE)
    return isTriggerType[item.type]
  })
}

/**
 * Make sure that all parameters
 * used by triggers are being watched
 */
async function watch () {
  for (const trigger of await findTriggers()) {
    const { device, path } = trigger.data?.emberplus || {}
    if (!device || !path) {
      continue
    }

    try {
      devices.get(device).watch(path)
    } catch (err) {
      logger.debug(err.message)
    }
  }
}

/**
 * Play the triggers matching
 * a change of a parameter
 * @param { String } deviceId
 * @param { String } path
 * @param { any } value
 * @param { any } previous
 */
async function handleChange (deviceId, path, value, previous) {
  for (const trigger of await findTriggers()) {
    const { device, path: triggerPath, condition, compare } = trigger.data?.emberplus || {}
    if (device !== deviceId || triggerPath !== path || !shouldFire(condition, value, previous, compare)) {
      continue
    }

    if (isRateLimited(trigger.id)) {
      logger.warn('Trigger is firing too often, skipping', trigger.id)
      continue
    }
    bridge.items.playItem(trigger.id)
  }
}

exports.handleChange = handleChange
exports.watch = watch
