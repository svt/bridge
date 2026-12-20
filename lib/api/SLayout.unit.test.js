jest.mock('../electron/electron.js', () => ({}))

require('./SCommands')
require('./SLayout')
require('./index')

const DIController = require('../../shared/DIController')
const merge = require('../../shared/merge')

function makeInstance () {
  const state = {
    _widgets: {
      'example.one': { id: 'example.one' },
      'example.two': { id: 'example.two' }
    },
    children: {
      root: {
        component: 'bridge.internals.tabs',
        children: { first: { component: 'bridge.internals.grid', title: 'First' } }
      }
    }
  }
  const SState = {
    getState: jest.fn(path => path === 'children.root' ? state.children.root : state[path]),
    applyState: jest.fn(set => merge.deep(state, set))
  }
  const SCommands = DIController.main.instantiate('SCommands', { Workspace: {} })
  const instance = DIController.main.instantiate('SLayout', { SCommands, SState })
  return { instance, state, SState, SCommands }
}

test('create an exposed tab command and preserve the existing tab order', async () => {
  const { state, SCommands } = makeInstance()
  expect(SCommands.listCommands()).toContainEqual(expect.objectContaining({ id: 'layout.createTab' }))

  const result = await new Promise(resolve => {
    SCommands.registerCommand('create-tab-transaction', resolve)
    SCommands.executeCommand('layout.createTab', 'create-tab-transaction', 'Playout')
  })

  expect(state.children.root.order).toEqual(['first', result.tabId])
  expect(state.children.root.children[result.tabId]).toEqual({ component: 'bridge.internals.grid', title: 'Playout' })
})

test('instantiate the layout service with the server API', () => {
  const { SCommands, SState } = makeInstance()
  const scope = Object.fromEntries([
    'SShortcuts', 'SVariables', 'SMessages', 'SSettings', 'SWidgets', 'SEvents', 'SFiles',
    'SClient', 'SServer', 'SSystem', 'SWindow', 'STypes', 'SItems', 'STime', 'SAuth'
  ].map(name => [name, {}]))
  const otherCommands = DIController.main.instantiate('SCommands', { Workspace: {} })
  const api = DIController.main.instantiate('SAPI', { ...scope, SCommands: otherCommands, SState })
  expect(api.layout).toBeDefined()
  expect(otherCommands.listCommands()).toContainEqual(expect.objectContaining({ id: 'layout.createTab' }))
  expect(SCommands).not.toBe(otherCommands)
})

test('return validation errors through the command transaction', async () => {
  const { SCommands, SState } = makeInstance()
  const result = await new Promise(resolve => {
    SCommands.registerCommand('invalid-tab-transaction', (value, error) => resolve({ value, error }))
    SCommands.executeCommand('layout.removeTab', 'invalid-tab-transaction', 'first')
  })
  expect(result.value).toBeUndefined()
  expect(result.error).toEqual(expect.objectContaining({ message: 'Cannot remove the last tab' }))
  expect(SState.applyState).not.toHaveBeenCalled()
})

test('reject invalid tab titles without changing state', () => {
  const { instance, SState } = makeInstance()
  expect(() => instance.createTab(' ')).toThrow('Tab title')
  expect(SState.applyState).not.toHaveBeenCalled()
})

test('expose every layout command with a positional argument schema', () => {
  const { SCommands } = makeInstance()
  const commands = SCommands.listCommands().filter(command => command.id.startsWith('layout.'))
  expect(commands.map(command => command.id)).toEqual([
    'layout.createTab', 'layout.renameTab', 'layout.reorderTab', 'layout.duplicateTab', 'layout.removeTab',
    'layout.addWidget', 'layout.updateWidget', 'layout.replaceWidget', 'layout.removeWidget'
  ])
  for (const command of commands) {
    expect(command.args.type).toBe('array')
    expect(command.description).toBeTruthy()
  }
})

test.each([
  ['createTab', ['Tab title']],
  ['renameTab', ['Tab ID', 'Tab title']],
  ['reorderTab', ['Tab ID', 'Zero-based tab index']],
  ['duplicateTab', ['Tab ID']],
  ['removeTab', ['Tab ID']],
  ['addWidget', ['Tab ID', 'Registered widget component ID', 'Widget position and size in grid cells']],
  ['updateWidget', ['Tab ID', 'Widget instance ID', 'Widget position and size in grid cells']],
  ['replaceWidget', ['Tab ID', 'Widget instance ID', 'Registered widget component ID']],
  ['removeWidget', ['Tab ID', 'Widget instance ID']]
])('expose the expected arguments for layout.%s', (name, descriptions) => {
  const { SCommands } = makeInstance()
  const command = SCommands.listCommands().find(command => command.id === `layout.${name}`)
  expect(command.args.minItems).toBe(descriptions.length)
  expect(command.args.maxItems).toBe(descriptions.length)
  expect(command.args.prefixItems.map(parameter => parameter.description)).toEqual(descriptions)
})

test('execute the layout workflow with positional command arguments', async () => {
  const { state, SCommands } = makeInstance()
  let transactionCount = 0
  const execute = (command, ...args) => new Promise((resolve, reject) => {
    const transaction = `layout-workflow-${transactionCount++}`
    SCommands.registerCommand(transaction, (result, error) => {
      if (error) return reject(new Error(error.message))
      resolve(result)
    })
    SCommands.executeCommand(command, transaction, ...args)
  })

  const { tabId } = await execute('layout.createTab', 'Playout')
  await execute('layout.renameTab', tabId, 'Live')
  await execute('layout.reorderTab', tabId, 0)
  const { widgetId } = await execute('layout.addWidget', tabId, 'example.one', { x: 0, y: 0, w: 4, h: 4 })
  await execute('layout.updateWidget', tabId, widgetId, { x: 4, y: 0, w: 4, h: 4 })
  await execute('layout.replaceWidget', tabId, widgetId, 'example.two')

  const tab = state.children.root.children[tabId]
  expect(tab.title).toBe('Live')
  expect(state.children.root.order[0]).toBe(tabId)
  expect(tab.children[widgetId].component).toBe('example.two')
  expect(tab.layout[widgetId]).toEqual({ x: 4, y: 0, w: 4, h: 4 })

  const duplicate = await execute('layout.duplicateTab', tabId)
  await execute('layout.removeWidget', tabId, widgetId)
  await execute('layout.removeTab', duplicate.tabId)
  expect(tab.children[widgetId]).toBeUndefined()
  expect(state.children.root.children[duplicate.tabId]).toBeUndefined()
})

test('rename, reorder, duplicate and remove tabs', () => {
  const { instance, state } = makeInstance()
  const { tabId } = instance.createTab('Second')
  instance.renameTab(tabId, 'Renamed')
  instance.reorderTab(tabId, 0)
  expect(state.children.root.order).toEqual([tabId, 'first'])

  const duplicate = instance.duplicateTab(tabId).tabId
  expect(state.children.root.order).toEqual([tabId, duplicate, 'first'])
  expect(state.children.root.children[duplicate]).toEqual({ component: 'bridge.internals.grid', title: 'Renamed Copy' })

  instance.removeTab(tabId)
  expect(state.children.root.order).toEqual([duplicate, 'first'])
  expect(state.children.root.children[tabId]).toBeUndefined()
})

test('preserve numeric tab order and repair missing or duplicate entries', () => {
  const { instance, state } = makeInstance()
  state.children.root.children = {
    1: { component: 'bridge.internals.grid' },
    2: { component: 'bridge.internals.grid' },
    3: { component: 'bridge.internals.grid' }
  }
  state.children.root.order = [2, '1', 2, 'missing']
  const { tabId } = instance.createTab('New')
  expect(state.children.root.order).toEqual(['2', '1', '3', tabId])
})

test('accept numeric tab IDs produced by the UI', () => {
  const { instance, state } = makeInstance()
  state.children.root.children = { 42: { component: 'bridge.internals.grid' } }
  state.children.root.order = [42]
  instance.renameTab(42, 'Numeric')
  const { widgetId } = instance.addWidget(42, 'example.one', { x: 0, y: 0, w: 1, h: 1 })
  expect(state.children.root.children['42'].title).toBe('Numeric')
  expect(state.children.root.children['42'].children[widgetId].component).toBe('example.one')
  const { tabId } = instance.duplicateTab(42)
  instance.removeTab(42)
  expect(state.children.root.order).toEqual([tabId])
})

test('reject invalid tab changes and preserve the last tab', () => {
  const { instance, SState } = makeInstance()
  expect(() => instance.removeTab('first')).toThrow('last tab')
  expect(() => instance.renameTab('missing', 'Name')).toThrow('Tab not found')
  expect(() => instance.reorderTab('first', 1)).toThrow('index')
  expect(() => instance.duplicateTab('__proto__')).toThrow('Tab not found')
  expect(SState.applyState).not.toHaveBeenCalled()
})

test('add, move, replace and remove a registered widget', () => {
  const { instance, state } = makeInstance()
  const tab = state.children.root.children.first
  const { widgetId } = instance.addWidget('first', 'example.one', { x: 0, y: 0, w: 12, h: 12 })
  expect(tab.children[widgetId]).toEqual({ component: 'example.one' })
  expect(tab.layout[widgetId]).toEqual({ x: 0, y: 0, w: 12, h: 12 })

  tab.children[widgetId].setting = 'preserved'
  instance.updateWidget('first', widgetId, { x: 12, y: 0, w: 12, h: 12 })
  instance.replaceWidget('first', widgetId, 'example.two')
  expect(tab.layout[widgetId]).toEqual({ x: 12, y: 0, w: 12, h: 12 })
  expect(tab.children[widgetId]).toEqual({ component: 'example.two', setting: 'preserved' })

  instance.removeWidget('first', widgetId)
  expect(tab.children[widgetId]).toBeUndefined()
  expect(tab.layout[widgetId]).toBeUndefined()
})

test('duplicate a tab without sharing its widget data', () => {
  const { instance, state } = makeInstance()
  const tab = state.children.root.children.first
  const { widgetId } = instance.addWidget('first', 'example.one', { x: 0, y: 0, w: 4, h: 4 })
  tab.children[widgetId].config = { value: 'original' }
  const { tabId } = instance.duplicateTab('first')
  const duplicate = state.children.root.children[tabId]
  expect(duplicate.children[widgetId].config).toEqual({ value: 'original' })
  duplicate.children[widgetId].config.value = 'changed'
  expect(tab.children[widgetId].config.value).toBe('original')
})

test('reject invalid widget operations without changing state', () => {
  const { instance, SState } = makeInstance()
  const rect = { x: 0, y: 0, w: 12, h: 12 }
  expect(() => instance.addWidget('first', 'unknown', rect)).toThrow('not registered')
  expect(() => instance.addWidget('first', 'example.one', { ...rect, x: 13 })).toThrow('24 by 12')
  expect(() => instance.addWidget('first', 'example.one', { ...rect, w: 0 })).toThrow('24 by 12')
  expect(() => instance.addWidget('first', 'example.one', { ...rect, x: 0.5 })).toThrow('24 by 12')
  expect(() => instance.removeWidget('first', 'missing')).toThrow('Widget not found')
  expect(SState.applyState).not.toHaveBeenCalled()
})

test('reject overlapping widgets but allow edge contact and moving a widget itself', () => {
  const { instance, SState } = makeInstance()
  const { widgetId } = instance.addWidget('first', 'example.one', { x: 0, y: 0, w: 12, h: 12 })
  expect(() => instance.addWidget('first', 'example.two', { x: 11, y: 0, w: 12, h: 12 })).toThrow('overlaps')
  const second = instance.addWidget('first', 'example.two', { x: 12, y: 0, w: 12, h: 12 })
  instance.updateWidget('first', widgetId, { x: 0, y: 0, w: 12, h: 12 })
  expect(() => instance.updateWidget('first', second.widgetId, { x: 11, y: 0, w: 12, h: 12 })).toThrow('overlaps')
  expect(SState.applyState).toHaveBeenCalledTimes(3)
})

test('reject missing root or a tab that is not a grid', () => {
  const { instance, state } = makeInstance()
  state.children.root.children.first.component = 'bridge.internals.tabs'
  expect(() => instance.addWidget('first', 'example.one', { x: 0, y: 0, w: 1, h: 1 })).toThrow('not a grid')
  state.children.root.component = 'bridge.internals.grid'
  expect(() => instance.createTab('New')).toThrow('Root layout')
})