// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

/**
 * @type { import('../../../api').Api }
 */
const bridge = require('bridge')

const manifest = require('../package.json')
const Device = require('./Device')

/**
 * @typedef {{
 *  id: String,
 *  name: String?,
 *  host: String?,
 *  port: (String | Number)?
 * }} DeviceSpec
 */

/**
 * @type { Map.<String, Device> }
 */
const devices = new Map()

function setStatus (id, status) {
  bridge.state.apply({
    plugins: {
      [manifest.name]: {
        status: {
          [id]: status
        }
      }
    }
  })
}

/**
 * Create, replace and close connections
 * to match the specified devices
 * @param { DeviceSpec[] } specs
 * @param { (deviceId: String, path: String, value: any, previous: any) => void } onChange
 */
function update (specs, onChange) {
  for (const [id, device] of devices) {
    const spec = specs.find(spec => spec.id === id)
    if (spec?.host && device.hasSameAddress(spec)) {
      continue
    }

    device.close()
    devices.delete(id)
    setStatus(id, { $delete: true })
  }

  for (const spec of specs) {
    if (!spec.host || devices.has(spec.id)) {
      continue
    }

    const device = new Device(spec)
    device.on('status', isConnected => setStatus(spec.id, { isConnected }))
    device.on('change', (path, value, previous) => onChange(spec.id, path, value, previous))

    devices.set(spec.id, device)
    setStatus(spec.id, { isConnected: false })
  }
}

/**
 * @param { String } id
 * @returns { Device }
 * @throws { Error } If there's no device with the id
 */
function get (id) {
  const device = devices.get(id)
  if (!device) {
    throw new Error('No such Ember+ device')
  }
  return device
}

exports.update = update
exports.get = get
