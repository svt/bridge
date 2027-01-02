// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

/**
 * @type { import('../../api').Api }
 */
const bridge = require('bridge')

const assets = require('../../assets.json')
const manifest = require('./package.json')

const triggers = require('./lib/triggers')
const devices = require('./lib/devices')
const types = require('./lib/types')

const Logger = require('../../lib/Logger')
const logger = new Logger({ name: 'EmberPlusPlugin' })

/*
Also picks up new triggers and reconnected
devices, watching a watched path does nothing
*/
const TRIGGER_SYNC_INTERVAL_MS = 2000

async function initWidget () {
  const cssPath = `${assets.hash}.${manifest.name}.bundle.css`
  const jsPath = `${assets.hash}.${manifest.name}.bundle.js`

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Ember+</title>
        <base href="/" />
        <link rel="stylesheet" href="${bridge.server.uris.STYLE_RESET}" />
        <link rel="stylesheet" href="${cssPath}" />
        <script src="${jsPath}" defer></script>
        <script>
          window.PLUGIN = ${JSON.stringify({ name: manifest.name })}
        </script>
      </head>
      <body>
        <div id="root"></div>
      </body>
    </html>
  `
  return await bridge.server.serveString(html)
}

function registerSettings () {
  bridge.settings.registerSetting({
    group: 'Ember+',
    title: 'Devices',
    inputs: [
      {
        type: 'list',
        label: 'Manage Ember+ providers that Bridge connects to',
        bind: `shared.plugins.${manifest.name}.settings.devices`,
        settings: [
          {
            title: 'Name',
            inputs: [{ type: 'string', bind: 'name', placeholder: 'Name' }]
          },
          {
            title: 'Host',
            inputs: [{ type: 'string', bind: 'host', placeholder: 'IP address or hostname' }]
          },
          {
            title: 'Port (default 9000)',
            inputs: [{ type: 'number', bind: 'port', min: 1, max: 65535 }]
          }
        ]
      }
    ]
  })
}

function handleDeviceChange (...args) {
  triggers.handleChange(...args)
    .catch(err => logger.warn('Failed to handle triggers', err.message))
}

async function handlePlay (item) {
  if (item?.type !== 'bridge.emberPlus.setValue') {
    return
  }

  const { device, path, value } = item.data?.emberPlus || {}
  try {
    await devices.get(device).write(path, value)
  } catch (err) {
    logger.warn('Failed to set value', path, err.message)
    bridge.messages.createWarningMessage({
      text: `Ember+: Failed to set value, ${err.message}`
    })
  }
}

/*
Activate the plugin and
bootstrap its contributions
*/
exports.activate = async () => {
  logger.debug('Activating Ember+ plugin')

  const htmlPath = await initWidget()
  types.init(htmlPath)
  registerSettings()

  bridge.commands.registerCommand('emberPlus.getChildren', (deviceId, path) => devices.get(deviceId).getChildren(path))
  bridge.events.on('item.play', handlePlay)

  /*
  Clear any statuses that were
  stored with the project
  */
  await bridge.state.apply({
    plugins: {
      [manifest.name]: {
        status: { $delete: true }
      }
    }
  })

  bridge.events.on('state.change', (state, set) => {
    if (!set?.plugins?.[manifest.name]?.settings?.devices) {
      return
    }
    devices.update(state?.plugins?.[manifest.name]?.settings?.devices || [], handleDeviceChange)
  })

  const specs = await bridge.state.get(`plugins.${manifest.name}.settings.devices`)
  devices.update(specs || [], handleDeviceChange)

  setInterval(() => {
    triggers.watch()
      .catch(err => logger.warn('Failed to watch triggers', err.message))
  }, TRIGGER_SYNC_INTERVAL_MS)

  bridge.widgets.registerWidget({
    id: 'bridge.plugins.emberPlus.browser',
    name: 'Ember+ browser',
    uri: `${htmlPath}?path=browser`,
    description: 'Browse the parameter trees of Ember+ devices',
    supportsFloat: true
  })

  bridge.widgets.registerWidget({
    id: 'bridge.plugins.emberPlus.status',
    name: 'Ember+ status',
    uri: `${htmlPath}?path=status`,
    description: 'A widget displaying the statuses of Ember+ devices',
    supportsFloat: true
  })
}
