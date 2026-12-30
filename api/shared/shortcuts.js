// SPDX-FileCopyrightText: 2022 Sveriges Television AB
//
// SPDX-License-Identifier: MIT

/**
 * @typedef {{
 *   id: String,
 *   action: String,
 *   description: String,
 *   trigger: String[]
 * }} ShortcutSpec
 *
 * @typedef {{
 *   trigger: String[]
 * }} ShortcutOverrideSpec
 */

const DIBase = require('../../shared/DIBase')

class Shortcuts extends DIBase {
  /**
   * Make a shortcut available
   * to the application
   * @param { ShortcutSpec } spec
   */
  registerShortcut (spec = {}) {
    return this.props.Commands.executeCommand('shortcuts.registerShortcut', spec)
  }

  /**
   * Get a shortcut's
   * specification
   * @param { String } id
   * @returns { Promise.<ShortcutSpec> }
   */
  getShortcut (id) {
    if (!id || typeof id !== 'string') {
      return
    }
    return this.props.State.getLocalState()?._shortcuts?.[id]
  }

  /**
   * Remove a registered shortcut
   * @param { string } id
   */
  removeShortcut (id) {
    if (!id || typeof id !== 'string') {
      return
    }
    this.props.Commands.executeCommand('shortcuts.removeShortcut', id)
  }

  /**
   * Get all shortcuts'
   * specifications
   * @returns { Promise.<ShortcutSpec[]> }
   */
  async getShortcuts () {
    const index = this.props.State.getLocalState()?._shortcuts
    const overrides = this.props.State.getLocalState()?._userDefaults?.shortcuts || {}

    return Object.values(index || {})
      .map(shortcut => {
        return {
          ...shortcut,
          ...(overrides[shortcut.id] || {})
        }
      })
  }

  /**
   * Register a new shortcut override
   *
   * Note that the override will be registered
   * to the user defaults this.props.State for the current
   * main process and not necessarily the local
   * user
   *
   * @param { String } id An identifier of the shortcut to override
   * @param { ShortcutOverrideSpec } spec A specification to use as an override
   * @returns { Promise.<void> }
   */
  async registerShortcutOverride (id, spec) {
    return this.props.Commands.executeCommand('shortcuts.registerShortcutOverride', id, spec)
  }

  /**
   * Clear any override for a
   * specific shortcut by its id
   * @param { String } id
   */
  async clearShortcutOverride (id) {
    return this.props.Commands.executeCommand('shortcuts.clearShortcutOverride', id)
  }

  /**
   * Get a shortcut override specification
   * for a shortcut by its id
   * @param { String } id
   * @returns { Promise.<ShortcutOverrideSpec | undefined> }
   */
  async getShortcutOverride (id) {
    return this.props.State.get(`_userDefaults.shortcuts.${id}`)
  }
}

module.exports = Shortcuts
