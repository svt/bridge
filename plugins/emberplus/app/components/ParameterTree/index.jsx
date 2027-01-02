import React from 'react'

import { Icon } from '../../../../../app/components/Icon'
import { useChildren } from '../../hooks/useChildren'

import './style.css'

function TreeNode ({ node, ...props }) {
  const { selectedPath, onSelect, getDragData, onContextMenu } = props

  const isNode = node.kind === 'NODE'
  const isParameter = node.kind === 'PARAMETER'
  const isSelected = node.path === selectedPath

  const [isExpanded, setIsExpanded] = React.useState(!!selectedPath?.startsWith(`${node.path}/`))
  const rowRef = React.useRef()

  React.useEffect(() => {
    if (isSelected) {
      rowRef.current?.scrollIntoView({ block: 'center' })
    }
  }, [])

  function handleClick () {
    if (isNode) {
      setIsExpanded(!isExpanded)
    } else if (isParameter) {
      onSelect?.(node)
    }
  }

  function handleContextMenu (e) {
    if (!isParameter || !onContextMenu) {
      return
    }
    e.preventDefault()
    onContextMenu(e, node)
  }

  function handleMenuClick (e) {
    e.stopPropagation()
    handleContextMenu(e)
  }

  function handleDragStart (e) {
    const data = getDragData?.(node)
    if (data) {
      e.dataTransfer.setData('bridge/item', JSON.stringify(data))
    }
  }

  return (
    <li>
      <div
        ref={rowRef}
        className={`ParameterTree-row${isSelected ? ' is-selected' : ''}`}
        onClick={() => handleClick()}
        onContextMenu={e => handleContextMenu(e)}
        onDragStart={e => handleDragStart(e)}
        draggable={isParameter && !!getDragData}
      >
        <span className='ParameterTree-toggle'>
          {
            isNode && (isExpanded ? '▾' : '▸')
          }
        </span>
        <span className='ParameterTree-name' title={node.path}>
          {node.label}
        </span>
        {
          isParameter &&
          <span>{String(node.value ?? '')}</span>
        }
        {
          isParameter && !node.isWritable &&
          <span className='ParameterTree-badge'>Read only</span>
        }
        {
          isParameter && onContextMenu &&
          <button className='Button--utility ParameterTree-menu' aria-label='Show actions' onClick={e => handleMenuClick(e)}>
            <Icon name='dots' />
          </button>
        }
      </div>
      {
        isExpanded &&
        <TreeChildren path={node.path} {...props} />
      }
    </li>
  )
}

function TreeChildren ({ path, ...props }) {
  const { nodes, error } = useChildren(props.deviceId, path)

  if (!nodes) {
    return <div className='ParameterTree-message'>{error || 'Loading…'}</div>
  }

  return (
    <ul className='ParameterTree-list'>
      {nodes.map(node => <TreeNode key={node.path} node={node} {...props} />)}
    </ul>
  )
}

/**
 * A lazily loaded tree of a device's parameters
 *
 * @param {{
 *  deviceId: String,
 *  selectedPath: String?,
 *  onSelect: ((node: any) => void)?,
 *  getDragData: ((node: any) => any)?,
 *  onContextMenu: ((e: MouseEvent, node: any) => void)?
 * }} props
 */
export function ParameterTree (props) {
  return (
    <div className='ParameterTree'>
      <TreeChildren key={props.deviceId} {...props} />
    </div>
  )
}
