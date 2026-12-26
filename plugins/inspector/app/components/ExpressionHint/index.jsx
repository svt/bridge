import React from 'react'
import './style.css'

import { Icon } from '../../../../../app/components/Icon'

export function ExpressionHint ({ onClick = () => {} }) {
  return (
    <div className='ExpressionHint' data-hint='Insert expression' data-hint-alignment='right' onClick={() => onClick()}>
      <Icon name='expression' />
    </div>
  )
}
