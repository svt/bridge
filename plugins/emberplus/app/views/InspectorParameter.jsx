import React from 'react'
import bridge from 'bridge'

import { DeviceSelect } from '../components/DeviceSelect'
import { SharedContext } from '../sharedContext'

export const InspectorParameter = () => {
  const [state] = React.useContext(SharedContext)
  const [selection, setSelection] = React.useState([])

  React.useEffect(() => {
    bridge.client.selection.getSelection().then(setSelection)
  }, [state])

  const current = state?.items?.[selection[0]]?.data?.emberplus

  function handleChange (set) {
    for (const id of selection) {
      bridge.items.applyItem(id, { data: { emberplus: set } }, true)
    }
  }

  function handlePathBlur (path) {
    if (path !== (current?.path || '')) {
      handleChange({ path })
    }
  }

  function handleBrowse () {
    const modalId = bridge.ui.modal.makeId()
    bridge.ui.modal.open({
      id: modalId,
      uri: `${window.location.origin}${window.location.pathname}?path=picker&modalId=${modalId}`
    })
  }

  return (
    <>
      <div className='u-marginBottom--5px u-width--100pct'>
        <DeviceSelect value={current?.device} onChange={device => handleChange({ device })} />
      </div>
      <div className='u-marginBottom--5px u-width--100pct'>
        <input
          key={current?.path}
          className='u-width--100pct'
          type='text'
          placeholder='Path/to/parameter'
          defaultValue={current?.path || ''}
          onBlur={e => handlePathBlur(e.target.value)}
        />
      </div>
      <div className='u-marginBottom--5px u-width--100pct'>
        <button className='Button u-width--100pct' onClick={() => handleBrowse()}>
          Browse
        </button>
      </div>
    </>
  )
}
