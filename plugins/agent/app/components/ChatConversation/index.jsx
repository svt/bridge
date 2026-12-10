import React from 'react'

import { ChatMessageToolUse } from '../ChatMessageToolUse'
import { ChatMessage } from '../ChatMessage'
import { ChatLoading } from '../ChatLoading'
import { ChatInteractionConfirm } from '../ChatInteractionConfirm'

const MESSAGE_RENDERER = {
  confirm: ChatInteractionConfirm,
  toolUse: ChatMessageToolUse,
  default: ChatMessage
}

export function ChatConversation ({ messages = [], busy = false, onSend, onRender }) {
  return (
    <>
      {messages.filter(item => item?.text).map(item => {
        const Component = MESSAGE_RENDERER[item.type] || MESSAGE_RENDERER.default
        return <div key={item.id} className='Chat-message'><Component {...item} animate={false} onSend={onSend} onRender={onRender} /></div>
      })}
      {busy && !messages.some(item => item.type === 'confirm' && item.approved === undefined) && <div className='Chat-message'><ChatLoading /></div>}
    </>
  )
}