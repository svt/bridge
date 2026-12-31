import React from 'react'
import bridge from 'bridge'

import { ParameterTree } from '../components/ParameterTree'
import { ModalHeader } from '../components/ModalHeader'
import { ModalFooter } from '../components/ModalFooter'
import { Header } from '../components/Header'
import { SharedContext } from '../sharedContext'

export const PickerModal = () => {
  const [state] = React.useContext(SharedContext)
  const [selection, setSelection] = React.useState([])
  const [selectedId, setSelectedId] = React.useState()

  const modalId = new URLSearchParams(window.location.search).get('modalId')

  React.useEffect(() => {
    bridge.client.selection.getSelection()
      .then(setSelection)
  }, [])

  const items = selection.map(id => state?.items?.[id])
  const current = items[0]?.data?.emberplus
  const deviceId = selectedId || current?.device
  const requiresWritable = items.some(item => item?.type === 'bridge.emberplus.setValue')

  function handleClose () {
    bridge.ui.modal.close(modalId)
  }

  async function handleSelect (node) {
    if (requiresWritable && !node.isWritable) {
      return
    }

    for (const id of selection) {
      await bridge.items.applyItem(id, { data: { emberplus: { device: deviceId, path: node.path } } }, true)
    }
    handleClose()
  }

  if (!state || !selection.length) {
    return null
  }

  return (
    <div className='View--flex'>
      <ModalHeader title={`Select a ${requiresWritable ? 'writable ' : ''}parameter`} />
      <Header deviceId={deviceId} onDeviceChange={setSelectedId} />
      {
        deviceId
          ? <ParameterTree deviceId={deviceId} selectedPath={current?.path} onSelect={handleSelect} />
          : <div className='ParameterTree' />
      }
      <ModalFooter onModalClose={() => handleClose()} />
    </div>
  )
}
