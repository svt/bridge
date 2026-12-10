const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { ThinkingOutline } = require('./ThinkingOutline')

afterEach(() => {
  jest.restoreAllMocks()
})

test('shows the animated outline only while active', () => {
  const targetRef = { current: null }
  const active = renderToStaticMarkup(React.createElement(ThinkingOutline, { targetRef, active: true }))
  const inactive = renderToStaticMarkup(React.createElement(ThinkingOutline, { targetRef, active: false }))

  expect(active).toContain('Palette-thinkingOutline is-visible')
  expect(inactive).not.toContain('is-visible')
  expect(active).toContain('Palette-thinkingGlow')
  expect(active).toContain('Palette-thinkingStroke')
  expect(active).toContain('aria-hidden="true"')
})

test('measures the palette after its ref is attached and follows resizes', () => {
  const targetRef = { current: null }
  const setOutline = jest.fn()
  let effect
  let resize
  const observe = jest.fn()
  const disconnect = jest.fn()
  const previousWindow = global.window
  const previousResizeObserver = global.ResizeObserver

  jest.spyOn(React, 'useState')
    .mockReturnValueOnce(['test-id', jest.fn()])
    .mockReturnValueOnce([{ left: 0, top: 0, width: 100, height: 100, radius: 6 }, setOutline])
  jest.spyOn(React, 'useEffect').mockImplementation(callback => { effect = callback })
  global.window = { getComputedStyle: () => ({ borderTopLeftRadius: '6px' }) }
  global.ResizeObserver = jest.fn(callback => {
    resize = callback
    return { observe, disconnect }
  })

  try {
    ThinkingOutline({ targetRef, active: true })
    const node = { offsetLeft: 10, offsetTop: 5, clientWidth: 500, clientHeight: 200 }
    targetRef.current = node
    const cleanup = effect()

    expect(observe).toHaveBeenCalledWith(node)
    expect(setOutline).toHaveBeenLastCalledWith({ left: 8.75, top: 3.75, width: 502.5, height: 202.5, radius: 6 })
    node.clientHeight = 300
    resize()
    expect(setOutline).toHaveBeenLastCalledWith({ left: 8.75, top: 3.75, width: 502.5, height: 302.5, radius: 6 })
    cleanup()
    expect(disconnect).toHaveBeenCalledTimes(1)
  } finally {
    global.window = previousWindow
    global.ResizeObserver = previousResizeObserver
  }
})