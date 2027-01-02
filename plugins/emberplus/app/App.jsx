import React from 'react'

import * as SharedContext from './sharedContext'

import { InspectorParameter } from './views/InspectorParameter'
import { PickerModal } from './views/PickerModal'
import { Browser } from './views/Browser'
import { Status } from './views/Status'

export default function App () {
  const view = new URLSearchParams(window.location.search).get('path')

  return (
    <SharedContext.Provider>
      {
        (function () {
          switch (view) {
            case 'inspector':
              return <InspectorParameter />
            case 'picker':
              return <PickerModal />
            case 'browser':
              return <Browser />
            case 'status':
              return <Status />
            default:
              return <></>
          }
        })()
      }
    </SharedContext.Provider>
  )
}
