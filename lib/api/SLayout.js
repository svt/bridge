const { v4: uuid } = require('uuid')

const DIController = require('../../shared/DIController')
const DIBase = require('../../shared/DIBase')

/**
 * JSON Schema for a non-empty string ID
 */
const ID = { type: 'string', minLength: 1 }

/**
 * JSON Schema for a string
 * or non-negative integer tab ID
 */
const TAB_ID = { anyOf: [ID, { type: 'integer', minimum: 0 }], description: 'Tab ID' }

/**
 * JSON Schema for a grid rectangle with
 * integer coordinates and dimensions
 */
const RECT = {
  type: 'object',
  description: 'Widget position and size in grid cells',
  properties: {
    x: { type: 'integer', minimum: 0 },
    y: { type: 'integer', minimum: 0 },
    w: { type: 'integer', minimum: 1 },
    h: { type: 'integer', minimum: 1 }
  },
  required: ['x', 'y', 'w', 'h'],
  additionalProperties: false
}

const TITLE = { ...ID, description: 'Tab title' }
const WIDGET_ID = { ...ID, description: 'Widget instance ID' }
const COMPONENT = { ...ID, description: 'Registered widget component ID' }
const INDEX = { type: 'integer', minimum: 0, description: 'Zero-based tab index' }

/**
 * A helper function for generating the
 * argument scheme for registered commands
 *
 * @param { ...Object } parameters JSON Schemas for the positional arguments
 * @returns { Object } JSON Schema for the positional arguments array
 */
function commandArgs (...parameters) {
  return {
    type: 'array',
    prefixItems: parameters,
    minItems: parameters.length,
    maxItems: parameters.length
  }
}

class SLayout extends DIBase {
  constructor (...args) {
    super(...args)
    this.#setup()
  }

  #setup () {
    this.props.SCommands.registerAsyncCommand('layout.createTab', this.createTab.bind(this), {
      label: 'Create tab',
      description: 'Create a tab and return its ID',
      args: commandArgs(TITLE),
      exposed: true
    })
    this.props.SCommands.registerAsyncCommand('layout.renameTab', this.renameTab.bind(this), {
      label: 'Rename tab',
      description: 'Rename a tab',
      args: commandArgs(TAB_ID, TITLE),
      exposed: true
    })
    this.props.SCommands.registerAsyncCommand('layout.reorderTab', this.reorderTab.bind(this), {
      label: 'Reorder tab',
      description: 'Move a tab to a zero-based index',
      args: commandArgs(TAB_ID, INDEX),
      exposed: true
    })
    this.props.SCommands.registerAsyncCommand('layout.duplicateTab', this.duplicateTab.bind(this), {
      label: 'Duplicate tab',
      description: 'Duplicate a tab and return its new ID',
      args: commandArgs(TAB_ID),
      exposed: true
    })
    this.props.SCommands.registerAsyncCommand('layout.removeTab', this.removeTab.bind(this), {
      label: 'Remove tab',
      description: 'Remove a tab and its contents',
      args: commandArgs(TAB_ID),
      exposed: true
    })
    this.props.SCommands.registerAsyncCommand('layout.addWidget', this.addWidget.bind(this), {
      label: 'Add widget',
      description: 'Add a registered widget to a tab and return its instance ID',
      args: commandArgs(TAB_ID, COMPONENT, RECT),
      exposed: true
    })
    this.props.SCommands.registerAsyncCommand('layout.updateWidget', this.updateWidget.bind(this), {
      label: 'Move or resize widget',
      description: 'Set the position and size of a widget',
      args: commandArgs(TAB_ID, WIDGET_ID, RECT),
      exposed: true
    })
    this.props.SCommands.registerAsyncCommand('layout.replaceWidget', this.replaceWidget.bind(this), {
      label: 'Replace widget',
      description: 'Change the type of a widget',
      args: commandArgs(TAB_ID, WIDGET_ID, COMPONENT),
      exposed: true
    })
    this.props.SCommands.registerAsyncCommand('layout.removeWidget', this.removeWidget.bind(this), {
      label: 'Remove widget',
      description: 'Remove a widget from a tab',
      args: commandArgs(TAB_ID, WIDGET_ID),
      exposed: true
    })
  }

  #getRoot () {
    const root = this.props.SState.getState('children.root')
    if (!root || root.component !== 'bridge.internals.tabs') {
      throw new Error('Root layout is not a tabs component')
    }
    return root
  }

  #getOrder (root) {
    const children = root.children || {}
    const order = []

    for (const value of Array.isArray(root.order) ? root.order : []) {
      if (typeof value !== 'string' && typeof value !== 'number') continue

      const id = String(value)
      if (Object.prototype.hasOwnProperty.call(children, id) && !order.includes(id)) {
        order.push(id)
      }
    }

    for (const id of Object.keys(children)) {
      if (!order.includes(id)) order.push(id)
    }

    return order
  }

  #getTab (root, tabId, requireGrid = false) {
    if (
      typeof tabId !== 'string' ||
      ['__proto__', 'constructor', 'prototype'].includes(tabId) ||
      !Object.prototype.hasOwnProperty.call(root.children || {}, tabId)
    ) {
      throw new Error('Tab not found')
    }

    const tab = root.children[tabId]
    if (!tab || (requireGrid && tab.component !== 'bridge.internals.grid')) {
      throw new Error('Tab is not a grid')
    }

    return tab
  }

  #getWidget (tab, widgetId) {
    if (typeof widgetId !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(widgetId) || !Object.prototype.hasOwnProperty.call(tab.children || {}, widgetId)) {
      throw new Error('Widget not found')
    }
    return tab.children[widgetId]
  }

  #validateComponent (component) {
    const widgets = this.props.SState.getState('_widgets') || {}
    if (typeof component !== 'string' || !Object.prototype.hasOwnProperty.call(widgets, component)) {
      throw new Error('Widget type is not registered')
    }
  }

  /**
   * Validate a rect used for
   * a widget in the layout grid
   *
   * @param { any } tab
   * @param { any } rect
   * @param { string } widgetId
   * @returns
   */
  #validateRect (tab, rect, widgetId) {
    // Check integer coordinates and grid bounds
    const hasIntegerCoordinates = rect && typeof rect === 'object' &&
      ['x', 'y', 'w', 'h'].every(key => Number.isInteger(rect[key]))
    const fitsGrid = hasIntegerCoordinates &&
      rect.x >= 0 && rect.y >= 0 && rect.w >= 1 && rect.h >= 1 &&
      rect.x + rect.w <= 24 && rect.y + rect.h <= 12

    if (!fitsGrid) {
      throw new Error('Widget rectangle must fit within the 24 by 12 grid')
    }

    // Check for collisions, excluding the widget being moved
    for (const [id, other] of Object.entries(tab.layout || {})) {
      if (id === widgetId || !other) continue
      const overlapsHorizontally = rect.x < other.x + other.w && rect.x + rect.w > other.x
      const overlapsVertically = rect.y < other.y + other.h && rect.y + rect.h > other.y
      if (overlapsHorizontally && overlapsVertically) {
        throw new Error('Widget rectangle overlaps another widget')
      }
    }
    // Keep only rectangle properties
    return { x: rect.x, y: rect.y, w: rect.w, h: rect.h }
  }

  /**
   * A helper wrapper to apply state updates
   * directly to the layout root
   * @param { any } set
   */
  #applyRoot (set) {
    this.props.SState.applyState({ children: { root: set } })
  }

  /**
   * A helper wrapper to apply state
   * updates for a tab in the layout root
   * @param { string } tabId
   * @param { any } set
   */
  #applyTab (tabId, set) {
    this.#applyRoot({ children: { [tabId]: set } })
  }

  /**
   * Create a new id and validate that
   * it's unique for the provided collection(s)
   * @param { ...any } collections
   * @returns { string }
   */
  #newId (...collections) {
    let id
    do {
      id = uuid()
    } while (collections.some(collection => Object.prototype.hasOwnProperty.call(collection || {}, id)))
    return id
  }

  /**
   * Make sure tab ids are returned
   * as strings rather then integers
   * @param { string | number } tabId
   * @returns { string }
   */
  #normalizeTabId (tabId) {
    if (Number.isSafeInteger(tabId) && tabId >= 0) {
      return String(tabId)
    }
    return tabId
  }

  #validateTitle (title) {
    if (typeof title !== 'string' || !title.trim()) {
      throw new Error('Tab title must be a non-empty string')
    }
  }

  createTab (title) {
    this.#validateTitle(title)

    const root = this.#getRoot()
    const tabId = this.#newId(root.children)
    const order = [...this.#getOrder(root), tabId]

    this.#applyRoot({
      order: { $replace: order },
      children: { [tabId]: { component: 'bridge.internals.grid', title } }
    })

    return { tabId }
  }

  renameTab (tabId, title) {
    tabId = this.#normalizeTabId(tabId)
    this.#validateTitle(title)

    const root = this.#getRoot()
    this.#getTab(root, tabId)

    this.#applyTab(tabId, { title })
  }

  reorderTab (tabId, index) {
    tabId = this.#normalizeTabId(tabId)
    const root = this.#getRoot()
    this.#getTab(root, tabId)

    const order = this.#getOrder(root)
    if (!Number.isInteger(index) || index < 0 || index >= order.length) {
      throw new Error('Tab index is out of bounds')
    }

    order.splice(order.indexOf(tabId), 1)
    order.splice(index, 0, tabId)

    this.#applyRoot({ order: { $replace: order } })
  }

  duplicateTab (tabId) {
    tabId = this.#normalizeTabId(tabId)
    const root = this.#getRoot()
    const tab = this.#getTab(root, tabId)

    const duplicate = JSON.parse(JSON.stringify(tab))
    if (typeof duplicate.title === 'string' && duplicate.title.length > 0) {
      duplicate.title = `${duplicate.title} Copy`
    }

    const duplicateId = this.#newId(root.children)
    const order = this.#getOrder(root)
    order.splice(order.indexOf(tabId) + 1, 0, duplicateId)

    this.#applyRoot({
      order: { $replace: order },
      children: { [duplicateId]: { $replace: duplicate } }
    })

    return { tabId: duplicateId }
  }

  removeTab (tabId) {
    tabId = this.#normalizeTabId(tabId)
    const root = this.#getRoot()
    this.#getTab(root, tabId)

    const order = this.#getOrder(root)
    if (order.length <= 1) {
      throw new Error('Cannot remove the last tab')
    }

    this.#applyRoot({
      order: { $replace: order.filter(id => id !== tabId) },
      children: { [tabId]: { $delete: true } }
    })
  }

  addWidget (tabId, component, rect) {
    tabId = this.#normalizeTabId(tabId)
    const tab = this.#getTab(this.#getRoot(), tabId, true)
    this.#validateComponent(component)
    const layout = this.#validateRect(tab, rect)
    const widgetId = this.#newId(tab.children, tab.layout)
    this.#applyTab(tabId, {
      layout: { [widgetId]: layout },
      children: { [widgetId]: { component } }
    })
    return { widgetId }
  }

  updateWidget (tabId, widgetId, rect) {
    tabId = this.#normalizeTabId(tabId)
    const tab = this.#getTab(this.#getRoot(), tabId, true)
    this.#getWidget(tab, widgetId)
    const layout = this.#validateRect(tab, rect, widgetId)
    this.#applyTab(tabId, { layout: { [widgetId]: layout } })
  }

  replaceWidget (tabId, widgetId, component) {
    tabId = this.#normalizeTabId(tabId)
    const tab = this.#getTab(this.#getRoot(), tabId, true)
    this.#getWidget(tab, widgetId)
    this.#validateComponent(component)
    this.#applyTab(tabId, { children: { [widgetId]: { component } } })
  }

  removeWidget (tabId, widgetId) {
    tabId = this.#normalizeTabId(tabId)
    const tab = this.#getTab(this.#getRoot(), tabId, true)
    this.#getWidget(tab, widgetId)
    this.#applyTab(tabId, {
      layout: { [widgetId]: { $delete: true } },
      children: { [widgetId]: { $delete: true } }
    })
  }
}

DIController.main.register('SLayout', SLayout, [
  'SCommands',
  'SState'
])
