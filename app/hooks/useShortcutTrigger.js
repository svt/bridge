import React from 'react'

/**
 * Get a shortcut's client-specific display
 * string and update it if overrides change
 *
 * @param { string | undefined } id                     The registered shortcut's identifier, if any
 * @param { () => (Object|Promise<Object>) } loadBridge A stable function that returns the Bridge API
 * @returns { string }                                  The formatted trigger, or an empty string while unavailable
 */
export function useShortcutTrigger (id, loadBridge) {
  const [trigger, setTrigger] = React.useState('')

  React.useEffect(() => {
    if (!id) {
      return
    }

    let active = true
    let bridge
    let version = 0

    async function updateShortcut () {
      const currentVersion = ++version
      await bridge.state.get()
      if (active && currentVersion === version) {
        setTrigger(bridge.shortcuts.getClientSpecificTriggerString(id))
      }
    }

    async function setup () {
      bridge = await loadBridge()
      if (!active) return
      await bridge.events.on('shortcuts.change', updateShortcut)
      if (!active) {
        bridge.events.off('shortcuts.change', updateShortcut)
        return
      }
      updateShortcut()
    }

    setTrigger('')
    setup()
    return () => {
      active = false
      if (bridge) bridge.events.off('shortcuts.change', updateShortcut)
    }
  }, [id, loadBridge])

  return id ? trigger : ''
}
