import React from 'react'
import './style.css'

import { Chat } from './views/Chat'
import { PaletteChat } from './views/PaletteChat'
import { Settings } from './views/Settings'

export default function () {
  const [params, setParams] = React.useState()

  React.useEffect(() => {
    setParams(new URLSearchParams(window.location.search))
  }, [])

  switch (params?.get('path')) {
    case 'chat':
      return <Chat />
    case 'palette-chat':
      return <PaletteChat sessionId={params.get('sessionId')} frameId={params.get('frameId')} />
    case 'settings':
      return <Settings />
    default:
      return <></>
  }
}