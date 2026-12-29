import React from 'react'
import bridge from 'bridge'

import './style.css'

import { Clock } from '../Clock'
import { Icon } from '../../../../../app/components/Icon'

const DEFAULT_CLOCK_ID = 'main'
const DEFAULT_RUNDOWN_ID = 'RUNDOWN_ROOT'

async function insertBelowSelection (itemId) {
  const selection = await bridge.client.selection.getSelection()
  const selectedId = selection?.[selection.length - 1]
  const selectedItem = selectedId ? await bridge.items.getItem(selectedId) : undefined

  if (!selectedItem?.parent) {
    await bridge.commands.executeCommand('rundown.appendItem', DEFAULT_RUNDOWN_ID, itemId)
    return
  }

  const parent = await bridge.items.getItem(selectedItem.parent)
  const index = (parent?.children || []).indexOf(selectedId) + 1
  await bridge.commands.executeCommand('rundown.moveItem', selectedItem.parent, index, itemId)
}

export const SelectableClock = ({ clockId: _clockId = window.WIDGET_DATA?.['clockId'] || DEFAULT_CLOCK_ID }) => {
  const [clocks, setClocks] = React.useState([])
  const [clockId, setClockId] = React.useState(_clockId)
  const [lastFrame, setLastFrame] = React.useState()

  const [canCreateTimecodeTriggers, setCanCreateTimecodeTriggers] = React.useState(false)

  React.useEffect(() => {
    function onClocksChange (newClocks) {
      setClocks(newClocks)
    }

    bridge.events.on('time.clocks.change', onClocksChange)
    return () => {
      bridge.events.off('time.clocks.change', onClocksChange)
    }
  }, [])

  /*
  Check if the selected clock supports timecode triggers
  whenever the list of clocks or the selected clock changes
  */
  React.useEffect(() => {
    const clock = clocks.find(clock => clock.id === clockId)
    setCanCreateTimecodeTriggers(clock?.supportsTimecodeTriggers)
  }, [clocks, clockId])

  React.useEffect(() => {
    async function initiallyUpdateClocks () {
      const clocks = await bridge.time.getAllClocks()
      setClocks(clocks)
    }
    initiallyUpdateClocks()
  }, [])

  React.useEffect(() => {
    if (!clockId) {
      return
    }

    function onFrame (newFrame) {
      setLastFrame(newFrame)
    }

    function unload () {
      bridge.events.off(`time.frame.${clockId}`, onFrame)
    }

    setLastFrame(undefined)
    bridge.events.on(`time.frame.${clockId}`, onFrame)
    window.addEventListener('beforeunload', unload)
    return () => {
      window.removeEventListener('beforeunload', unload)
      unload()
    }
  }, [clockId])

  function handleClockSelectChange (e) {
    setClockId(e.target.value)
    window.WIDGET_UPDATE({
      'clockId': e.target.value
    })
  }

  async function handleCaptureAsTimecodeTrigger () {
    if (!lastFrame) {
      bridge.messages.createWarningMessage({
        text: 'Unable to create trigger, clock doesn\'t seem to be running',
        local: true
      })
      return
    }

    const itemId = await bridge.commands.executeCommand('timecode.createTriggerForClock', clockId, lastFrame)
    if (itemId) {
      await insertBelowSelection(itemId)
    }
  }

  return (
    <div className='SelectableClock'>
      <header className='SelectableClock-header'>
        <select className='SelectableClock-clockSelector Select--small' value={clockId || ''} onChange={e => handleClockSelectChange(e)}>
          <option value='none'>None</option>
          {
            clocks.map(clock => {
              return <option key={clock.id} value={clock.id}>{clock.label || 'Unnamed clock'}</option>
            })
          }
        </select>
        <button
          className='SelectableClock-createTriggerButton Button--utility'
          disabled={!canCreateTimecodeTriggers}
          onClick={() => handleCaptureAsTimecodeTrigger()}
        >
          <Icon name='trigger' />
          Capture
        </button>
      </header>
      <div className='SelectableClock-body'>
        <Clock frame={lastFrame} />
      </div>
    </div>
  )
}
