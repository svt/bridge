import React from 'react'
import './style.css'

export const ModalFooter = ({ onModalClose = () => {} }) => {
  return (
    <footer className='ModalFooter'>
      <div className='ModalFooter-section'></div>
      <div className='ModalFooter-section'>
        <button className='Button--ghost' onClick={() => onModalClose()}>
          Cancel
        </button>
      </div>
    </footer>
  )
}
