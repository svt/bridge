import React from 'react'
import bridge from 'bridge'

import { useEffectWhileLoaded } from '../../shared/hooks/useEffectWhileLoaded'

/**
 * A context holding the
 * state shared across clients
 * @type { React.Context }
 */
export const SharedContext = React.createContext()

export const Provider = ({ children }) => {
  const [state, setState] = React.useState()

  React.useEffect(() => {
    bridge.state.get().then(setState)
  }, [])

  useEffectWhileLoaded(() => {
    function onStateChange (state) {
      setState({ ...state })
    }
    bridge.events.on('state.change', onStateChange)

    return () => bridge.events.off('state.change', onStateChange)
  }, [])

  return (
    <SharedContext.Provider value={[state]}>
      {children}
    </SharedContext.Provider>
  )
}
