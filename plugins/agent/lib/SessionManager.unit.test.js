const SessionManager = require('./SessionManager')

test('keeps sessions isolated and terminates removed sessions', async () => {
  const agents = []
  const manager = new SessionManager(async () => {
    const agent = { terminate: jest.fn() }
    agents.push(agent)
    return agent
  })

  const first = await manager.create()
  const second = await manager.create()
  first.messages.push({ text: 'first' })

  expect(first.id).not.toBe(second.id)
  expect(second.messages).toEqual([])
  expect(manager.list()).toHaveLength(2)
  await manager.remove(first.id)
  expect(agents[0].terminate).toHaveBeenCalledTimes(1)
  expect(manager.get(first.id)).toBeUndefined()
  expect(manager.get(second.id)).toBe(second)
})

test('denies a pending approval when a session is removed', async () => {
  const manager = new SessionManager(async () => ({ terminate: jest.fn() }))
  const session = await manager.create()
  session.pendingApproval = { resolve: jest.fn() }

  await manager.remove(session.id)
  expect(session.pendingApproval.resolve).toHaveBeenCalledWith(false)
})