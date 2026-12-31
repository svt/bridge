import React from 'react'
import bridge from 'bridge'

/*
The worker answers from its cached
tree, making polling inexpensive
*/
const POLL_INTERVAL_MS = 1000

/**
 * Keep the children of a node up to date
 * @param { String } deviceId
 * @param { String? } path
 * @returns {{ nodes: any[]?, error: String? }}
 */
export function useChildren (deviceId, path) {
  const [result, setResult] = React.useState({})

  React.useEffect(() => {
    let timeout
    let isActive = true

    async function poll () {
      let next
      try {
        next = { nodes: await bridge.commands.executeCommand('emberplus.getChildren', deviceId, path) }
      } catch (err) {
        next = { error: err.message }
      }

      if (!isActive) {
        return
      }
      setResult(next)
      timeout = setTimeout(poll, POLL_INTERVAL_MS)
    }
    poll()

    return () => {
      isActive = false
      clearTimeout(timeout)
    }
  }, [deviceId, path])

  return result
}
