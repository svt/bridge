import React from 'react'
import { v4 as uuidv4 } from 'uuid'

const BORDER_WIDTH = 1.25

export function ThinkingOutline ({ targetRef, active }) {
  const [id] = React.useState(() => uuidv4())
  const [outline, setOutline] = React.useState({ left: 0, top: 0, width: 100, height: 100, radius: 6 })

  React.useEffect(() => {
    const node = targetRef.current
    if (!node) return

    function updateOutline () {
      const styles = window.getComputedStyle(node)
      setOutline({
        left: node.offsetLeft - BORDER_WIDTH,
        top: node.offsetTop - BORDER_WIDTH,
        width: Math.max(2, node.clientWidth + BORDER_WIDTH * 2),
        height: Math.max(2, node.clientHeight + BORDER_WIDTH * 2),
        radius: parseFloat(styles.borderTopLeftRadius) || 0
      })
    }

    updateOutline()
    const observer = new ResizeObserver(updateOutline)
    observer.observe(node)
    return () => observer.disconnect()
  }, [targetRef])

  const inset = BORDER_WIDTH / 2
  const width = Math.max(0, outline.width - inset * 2)
  const height = Math.max(0, outline.height - inset * 2)
  const radius = Math.max(0, Math.min(outline.radius - inset, width / 2, height / 2))
  const glowId = `palette-glow-${id}`
  const strokeId = `palette-stroke-${id}`

  return (
    <svg
      className={`Palette-thinkingOutline ${active ? 'is-visible' : ''}`}
      style={{ left: outline.left, top: outline.top, width: outline.width, height: outline.height }}
      viewBox={`0 0 ${outline.width} ${outline.height}`}
      aria-hidden='true'
      focusable='false'
    >
      <defs>
        <linearGradient id={glowId} x1='0%' y1='0%' x2='100%' y2='100%'>
          <stop offset='0%' stopColor='var(--agent-thinking-c1)' />
          <stop offset='35%' stopColor='var(--agent-thinking-c2)' />
          <stop offset='70%' stopColor='var(--agent-thinking-c3)' />
          <stop offset='100%' stopColor='var(--agent-thinking-c4)' />
        </linearGradient>
        <linearGradient id={strokeId} x1='100%' y1='0%' x2='0%' y2='100%'>
          <stop offset='0%' stopColor='var(--agent-thinking-c2)' />
          <stop offset='30%' stopColor='var(--agent-thinking-c3)' />
          <stop offset='65%' stopColor='var(--agent-thinking-c4)' />
          <stop offset='100%' stopColor='var(--agent-thinking-c1)' />
        </linearGradient>
      </defs>
      <rect className='Palette-thinkingGlow' style={{ stroke: `url(#${glowId})` }} x={inset} y={inset} width={width} height={height} rx={radius} ry={radius} pathLength='100' />
      <rect className='Palette-thinkingStroke' style={{ stroke: `url(#${strokeId})`, strokeWidth: BORDER_WIDTH }} x={inset} y={inset} width={width} height={height} rx={radius} ry={radius} pathLength='100' />
    </svg>
  )
}