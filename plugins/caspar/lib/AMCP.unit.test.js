jest.mock('bridge', () => ({}))

const AMCP = require('./AMCP')

test('formats a foreground LOAD without autoplay', () => {
  const command = AMCP.load('media/example', true, 25, 50, undefined, true, { channel: 1, layer: 10 })

  expect(command).toMatch(/^LOAD 1-10 "media\/example" LOOP SEEK 25 LENGTH 50/)
  expect(command).not.toContain('AUTO')
})