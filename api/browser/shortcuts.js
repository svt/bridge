// SPDX-FileCopyrightText: 2026 Axel Boberg
//
// SPDX-License-Identifier: MIT

const DIController = require('../../shared/DIController')
const Shortcuts = require('../shared/shortcuts')

const InvalidArgumentError = require('../error/InvalidArgumentError')

const COMMAND_IDENTIFIER = 'command:'

class ClientShortcuts extends Shortcuts {
  dispatchShortcut (action) {
    if (typeof action !== 'string') {
      throw new InvalidArgumentError('Shortcut action must be a string')
    }

    /*
    If the action is a command, that is, starting with 'command:',
    execute it rather than emitting the shortcut event
    */
    if (action.startsWith(COMMAND_IDENTIFIER)) {
      const command = action.substring(COMMAND_IDENTIFIER.length)
      this.props.Commands.executeCommand(command)
    } else {
      this.props.Events.emitLocally('shortcut', action)
    }
  }

  /**
   * Format a shortcut's effective trigger
   * for the current browser client
   *
   * @param { string } id The registered shortcut's identifier
   * @returns { string } The formatted trigger, or an empty string if unavailable
   */
  getClientSpecificTriggerString (id) {
    const shortcut = this.getShortcut(id)
    if (!shortcut) {
      return ''
    }

    const trigger = this.props.State.getLocalState()?._userDefaults?.shortcuts?.[id]?.trigger ?? shortcut.trigger
    if (!Array.isArray(trigger)) {
      return ''
    }

    const platform = window.navigator.userAgentData?.platform || window.navigator.platform
    const isMac = /mac/i.test(platform || '')
    const labels = isMac
      ? { CommandOrControl: '⌘', Meta: '⌘', Alt: '⌥', Shift: '⇧' }
      : { CommandOrControl: 'Ctrl' }

    return trigger.map(key => labels[key] || key).join(isMac ? '' : '+')
  }
}

DIController.main.register('Shortcuts', ClientShortcuts, [
  /*
  This list must include requirements
  from the base Shortcuts class
  */
  'State',
  'Events',
  'Commands'
])
